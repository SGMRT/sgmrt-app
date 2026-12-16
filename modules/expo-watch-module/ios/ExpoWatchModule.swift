import ExpoModulesCore
import HealthKit
import WatchConnectivity
import os

/// 폰과 워치 앱 사이의 WatchConnectivity 연결.
///
/// 폰이 보내는 것은 두 가지다.
/// - 명령(pause·resume·stop): 늦게라도 닿아야 한다. 워치가 바로 받을 수 있으면 메시지로,
///   아니면 applicationContext 로 보낸다. applicationContext 는 마지막 값만 남으므로
///   지난 명령이 쌓였다가 나중에 한꺼번에 재생되지 않는다.
/// - 동기화(거리·시간·페이스): 자주 보내고 낡으면 쓸모가 없다. 바로 받을 수 있을 때만 보낸다.
fileprivate final class WatchLink: NSObject, WCSessionDelegate {
  weak var module: ExpoWatchModule?
  private let logger = Logger(subsystem: "ExpoWatchModule", category: "WC")
  private var activationWaiters: [CheckedContinuation<Void, Never>] = []
  private let lock = NSLock()

  let iso: ISO8601DateFormatter = {
    let f = ISO8601DateFormatter()
    f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    return f
  }()

  func activate() {
    guard WCSession.isSupported() else { return }
    let s = WCSession.default
    if s.delegate == nil { s.delegate = self }
    if s.activationState != .activated { s.activate() }
  }

  /// 활성화가 끝날 때까지 기다린다. isPaired·isWatchAppInstalled 는 그 뒤에야 맞는 값이다.
  func waitUntilActivated(timeout: TimeInterval = 2) async {
    activate()
    guard WCSession.isSupported(), WCSession.default.activationState != .activated else { return }
    await withTaskGroup(of: Void.self) { group in
      group.addTask {
        await withCheckedContinuation { (cont: CheckedContinuation<Void, Never>) in
          self.lock.lock()
          if WCSession.default.activationState == .activated {
            self.lock.unlock()
            cont.resume()
            return
          }
          self.activationWaiters.append(cont)
          self.lock.unlock()
        }
      }
      group.addTask { try? await Task.sleep(nanoseconds: UInt64(timeout * 1_000_000_000)) }
      await group.next()
      group.cancelAll()
    }
  }

  /// 워치 앱을 쓸 수 있는가. 짝지은 워치가 없거나 앱이 깔리지 않았으면 false.
  var canReachWatchApp: Bool {
    guard WCSession.isSupported() else { return false }
    let s = WCSession.default
    return s.activationState == .activated && s.isPaired && s.isWatchAppInstalled
  }

  func sendCommand(_ cmd: String, eventTs: String?) -> Bool {
    guard canReachWatchApp else { return false }
    let payload: [String: Any] = [
      "cmd": cmd,
      "eventTs": eventTs ?? iso.string(from: Date()),
    ]
    let s = WCSession.default
    if s.isReachable {
      s.sendMessage(payload, replyHandler: nil) { [weak self] err in
        self?.logger.debug("command \(cmd, privacy: .public) failed, using context: \(err.localizedDescription, privacy: .public)")
        try? s.updateApplicationContext(payload)
      }
      return true
    }
    do {
      try s.updateApplicationContext(payload)
      return true
    } catch {
      logger.debug("updateApplicationContext failed: \(error.localizedDescription, privacy: .public)")
      return false
    }
  }

  func sendSync(_ payload: [String: Any]) {
    guard canReachWatchApp, WCSession.default.isReachable else { return }
    // JS 의 null 은 NSNull 로 온다. WatchConnectivity 는 property list 타입만 받으므로 뺀다.
    var body = payload.filter { !($0.value is NSNull) }
    body["type"] = "sync"
    WCSession.default.sendMessage(body, replyHandler: nil, errorHandler: nil)
  }

  // MARK: WCSessionDelegate

  func session(_ session: WCSession,
               activationDidCompleteWith activationState: WCSessionActivationState,
               error: Error?) {
    if let error { logger.debug("activation failed: \(error.localizedDescription, privacy: .public)") }
    lock.lock()
    let waiters = activationWaiters
    activationWaiters.removeAll()
    lock.unlock()
    waiters.forEach { $0.resume() }
  }

  func sessionDidBecomeInactive(_ session: WCSession) {}
  func sessionDidDeactivate(_ session: WCSession) { WCSession.default.activate() }

  func session(_ session: WCSession, didReceiveMessage message: [String: Any]) {
    forward(message)
  }

  func session(_ session: WCSession, didReceiveUserInfo userInfo: [String: Any] = [:]) {
    forward(userInfo)
  }

  private func forward(_ obj: [String: Any]) {
    switch obj["type"] as? String {
    case "state":
      module?.emit("watchState", [
        "state": obj["state"] ?? NSNull(),
        "reason": obj["reason"] ?? NSNull(),
        "ts": obj["ts"] ?? NSNull(),
      ])
    case "bpm":
      module?.emit("heartRate", [
        "bpm": obj["bpm"] ?? 0,
        "ts": obj["ts"] ?? NSNull(),
      ])
    case "control":
      module?.emit("watchControl", [
        "action": obj["action"] ?? NSNull(),
        "ts": obj["ts"] ?? NSNull(),
      ])
    default:
      break
    }
  }
}

public final class ExpoWatchModule: Module {
  private let healthStore = HKHealthStore()
  private let logger = Logger(subsystem: "ExpoWatchModule", category: "HK")
  private var hasListeners = false
  private let link = WatchLink()

  public func definition() -> ModuleDefinition {
    Name("ExpoWatchModule")

    OnCreate {
      self.link.module = self
      self.link.activate()
    }

    Events("heartRate", "watchState", "watchControl")
    OnStartObserving { self.hasListeners = true }
    OnStopObserving { self.hasListeners = false }

    /// 워치 앱을 띄우고 러닝을 시작하게 한다.
    ///
    /// 워치 앱은 `handle(_ workoutConfiguration:)` 에서 스스로 운동을 시작하므로
    /// 시작 명령을 따로 보내지 않는다. 짝지은 워치나 워치 앱이 없으면 오류가 아니라
    /// "unavailable" 을 돌려준다.
    AsyncFunction("startWatchWorkout") { () async throws -> String in
      await self.link.waitUntilActivated()
      guard self.link.canReachWatchApp, HKHealthStore.isHealthDataAvailable() else {
        return "unavailable"
      }
      let config = HKWorkoutConfiguration()
      config.activityType = .running
      config.locationType = .outdoor
      try await self.healthStore.startWatchApp(toHandle: config)
      return "started"
    }

    Function("pauseWatch") { (eventTs: String?) -> Bool in
      self.link.sendCommand("pause", eventTs: eventTs)
    }

    Function("resumeWatch") { (eventTs: String?) -> Bool in
      self.link.sendCommand("resume", eventTs: eventTs)
    }

    Function("stopWatch") { (eventTs: String?) -> Bool in
      self.link.sendCommand("stop", eventTs: eventTs)
    }

    Function("syncWatch") { (payload: [String: Any]) in
      self.link.sendSync(payload)
    }
  }

  fileprivate func emit(_ name: String, _ body: [String: Any]) {
    guard hasListeners else { return }
    sendEvent(name, body)
  }
}

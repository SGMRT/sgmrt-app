//
//  PhoneLink.swift
//  app
//

import Foundation
import WatchConnectivity
import os

/// 폰 앱과 주고받는 WatchConnectivity 연결.
///
/// 받는 것
/// - 명령(pause·resume·stop): 폰이 시작한 러닝을 폰에서 조작했을 때. 메시지나 applicationContext 로 온다.
/// - 동기화(sync): 폰이 잰 거리·시간·페이스. 워치는 폰이 시작한 러닝에서 이 값을 보여 준다.
///
/// 보내는 것
/// - 심박(bpm): 낡으면 쓸모없으므로 폰이 바로 받을 수 있을 때만 보낸다.
/// - 조작(control): 워치에서 누른 일시정지·재개·종료. 늦게라도 닿아야 하므로 못 닿으면 큐에 넣는다.
///
/// 값은 모두 property list 타입이어야 한다. NSNull 을 넣으면 WatchConnectivity 가 거절한다.
final class PhoneLink: NSObject, WCSessionDelegate {
  enum Command: String { case pause, resume, stop }

  struct Sync {
    let distanceM: Double
    let elapsedSec: Double
    let paceSecPerKm: Double?
    let receivedAt: Date
  }

  /// 메인 스레드에서 불린다.
  var onCommand: ((Command, Date) -> Void)?
  /// 메인 스레드에서 불린다.
  var onSync: ((Sync) -> Void)?

  private let log = Logger(subsystem: "WatchApp", category: "WC")
  private let iso: ISO8601DateFormatter = {
    let f = ISO8601DateFormatter()
    f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    return f
  }()

  func activate() {
    guard WCSession.isSupported() else { return }
    let s = WCSession.default
    s.delegate = self
    s.activate()
  }

  func sendHeartRate(_ bpm: Double) {
    guard WCSession.isSupported(), WCSession.default.isReachable else { return }
    WCSession.default.sendMessage(["type": "bpm", "bpm": bpm, "ts": iso.string(from: Date())],
                                  replyHandler: nil, errorHandler: nil)
  }

  func sendControl(_ action: Command) {
    guard WCSession.isSupported(), WCSession.default.activationState == .activated else { return }
    let payload: [String: Any] = ["type": "control", "action": action.rawValue, "ts": iso.string(from: Date())]
    let s = WCSession.default
    if s.isReachable {
      s.sendMessage(payload, replyHandler: nil) { [weak self] error in
        self?.log.debug("control message failed, queueing: \(error.localizedDescription, privacy: .public)")
        s.transferUserInfo(payload)
      }
    } else {
      s.transferUserInfo(payload)
    }
  }

  // MARK: WCSessionDelegate

  func session(_ session: WCSession,
               activationDidCompleteWith activationState: WCSessionActivationState,
               error: Error?) {
    if let error { log.debug("activation failed: \(error.localizedDescription, privacy: .public)") }
  }

  func session(_ session: WCSession, didReceiveMessage message: [String: Any]) {
    route(message)
  }

  func session(_ session: WCSession, didReceiveApplicationContext applicationContext: [String: Any]) {
    route(applicationContext)
  }

  func session(_ session: WCSession, didReceiveUserInfo userInfo: [String: Any] = [:]) {
    route(userInfo)
  }

  private func route(_ obj: [String: Any]) {
    if obj["type"] as? String == "sync" {
      guard let distance = (obj["distanceM"] as? NSNumber)?.doubleValue,
            let elapsed = (obj["elapsedSec"] as? NSNumber)?.doubleValue else { return }
      let sync = Sync(distanceM: distance,
                      elapsedSec: elapsed,
                      paceSecPerKm: (obj["paceSecPerKm"] as? NSNumber)?.doubleValue,
                      receivedAt: Date())
      DispatchQueue.main.async { self.onSync?(sync) }
      return
    }
    guard let raw = obj["cmd"] as? String, let command = Command(rawValue: raw) else { return }
    let issuedAt = (obj["eventTs"] as? String).flatMap(iso.date(from:)) ?? Date()
    DispatchQueue.main.async { self.onCommand?(command, issuedAt) }
  }
}

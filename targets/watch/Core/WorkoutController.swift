//
//  WorkoutController.swift
//  app
//

import Foundation
import HealthKit
import os

/// 워치의 러닝 한 번을 맡는다. 화면이 보는 값도 여기 있다.
///
/// 러닝은 두 곳에서 시작된다.
/// - 폰: 폰이 `startWatchApp(toHandle:)` 로 앱을 깨우면 AppDelegate 가 `start(source: .phone)` 를 부른다.
///   기록은 폰이 저장하므로 워치 운동은 버린다. 화면의 거리·시간·페이스는 폰이 보낸 값이고,
///   워치에서 누른 조작은 폰으로 보내 폰 러닝도 같이 움직인다.
/// - 워치: 시작 버튼. 운동과 경로를 건강 앱에 저장하고, 폰 앱이 나중에 가져간다.
@MainActor
final class WorkoutController: NSObject, ObservableObject {
  enum Phase { case idle, running, paused, ended }
  enum Source { case phone, watch }

  struct Summary {
    let distanceM: Double
    let elapsed: TimeInterval
    let paceSecPerKm: Double?
    let cadenceSpm: Int?
    let calories: Int
  }

  @Published private(set) var phase: Phase = .idle
  @Published private(set) var source: Source = .watch
  @Published private(set) var bpm: Int?
  @Published private(set) var distanceM: Double = 0
  @Published private(set) var paceSecPerKm: Double?
  @Published private(set) var cadenceSpm: Int?
  @Published private(set) var calories: Int = 0
  /// 워치에서 시작한 러닝을 마친 뒤 완료 화면에 보이는 값
  @Published private(set) var summary: Summary?

  private let log = Logger(subsystem: "WatchApp", category: "Workout")
  private let healthStore = HKHealthStore()
  private let link: PhoneLink
  private let cadence = StepCadenceService()
  private var session: HKWorkoutSession?
  private var builder: HKLiveWorkoutBuilder?
  private var route: RouteRecorder?
  private var startedAt: Date?
  /// 폰이 보낸 마지막 경과 시간과 받은 시각. 폰이 시작한 러닝에서만 쓴다.
  private var phoneClock: (elapsed: TimeInterval, at: Date)?

  init(link: PhoneLink) {
    self.link = link
    super.init()
    cadence.onCadence = { [weak self] spm in
      Task { @MainActor in self?.cadenceSpm = spm }
    }
    link.onCommand = { [weak self] command, issuedAt in
      self?.handlePhone(command, issuedAt: issuedAt)
    }
    link.onSync = { [weak self] sync in
      self?.applyPhoneSync(sync)
    }
  }

  /// 기본 인자로 쓰이므로 액터 밖에서도 만들 수 있게 매번 새로 만든다.
  nonisolated static var runningConfiguration: HKWorkoutConfiguration {
    let c = HKWorkoutConfiguration()
    c.activityType = .running
    c.locationType = .outdoor
    return c
  }

  var isActive: Bool { phase == .running || phase == .paused }

  /// 화면에 보일 경과 시간
  func elapsed(at date: Date) -> TimeInterval {
    switch phase {
    case .idle: return 0
    case .ended: return summary?.elapsed ?? 0
    case .running, .paused:
      if source == .phone, let clock = phoneClock {
        return phase == .running ? clock.elapsed + date.timeIntervalSince(clock.at) : clock.elapsed
      }
      return builder?.elapsedTime(at: date) ?? 0
    }
  }

  // MARK: Lifecycle

  func start(source: Source, configuration: HKWorkoutConfiguration = WorkoutController.runningConfiguration) async {
    // 워치에서 이미 뛰고 있으면 폰 시작은 무시한다. 심박은 계속 폰으로 간다.
    guard !isActive, session == nil else { return }
    do {
      try await requestAuthorization()
      let s = try HKWorkoutSession(healthStore: healthStore, configuration: configuration)
      let b = s.associatedWorkoutBuilder()
      b.dataSource = HKLiveWorkoutDataSource(healthStore: healthStore, workoutConfiguration: configuration)
      s.delegate = self
      b.delegate = self

      resetMetrics()
      summary = nil
      self.source = source
      session = s
      builder = b

      let now = Date()
      startedAt = now
      s.startActivity(with: now)
      try await b.beginCollection(at: now)
      cadence.start(healthStore: healthStore, from: now)
      if source == .watch {
        let r = RouteRecorder(healthStore: healthStore)
        r.start()
        route = r
      }
      phase = .running
    } catch {
      log.error("start failed: \(error.localizedDescription, privacy: .public)")
      session?.end()
      clearSession()
      phase = .idle
    }
  }

  /// 워치 화면의 일시정지
  func pause() { pause(notifyPhone: true) }
  /// 워치 화면의 재개
  func resume() { resume(notifyPhone: true) }
  /// 워치 화면의 종료
  func stop() { Task { await stop(notifyPhone: true) } }

  /// 완료 화면을 닫고 시작 화면으로 간다.
  func dismissSummary() {
    guard phase == .ended else { return }
    summary = nil
    resetMetrics()
    phase = .idle
  }

  private func pause(notifyPhone: Bool) {
    guard phase == .running, let s = session else { return }
    s.pause()
    phase = .paused
    if notifyPhone && source == .phone { link.sendControl(.pause) }
  }

  private func resume(notifyPhone: Bool) {
    guard phase == .paused, let s = session else { return }
    s.resume()
    phase = .running
    if notifyPhone && source == .phone { link.sendControl(.resume) }
  }

  private func stop(notifyPhone: Bool) async {
    guard isActive, let s = session, let b = builder else { return }
    if notifyPhone && source == .phone { link.sendControl(.stop) }

    let end = Date()
    let finished = Summary(distanceM: distanceM,
                           elapsed: elapsed(at: end),
                           paceSecPerKm: paceSecPerKm,
                           cadenceSpm: cadenceSpm,
                           calories: calories)
    let saves = source == .watch
    let recorder = route
    clearSession()
    // 저장을 기다리지 않고 화면부터 넘긴다.
    if saves {
      summary = finished
      phase = .ended
    } else {
      resetMetrics()
      phase = .idle
    }

    s.stopActivity(with: end)
    s.end()
    cadence.stop()
    recorder?.stopCollecting()

    do {
      try await b.endCollection(at: end)
      if saves {
        let workout = try await b.finishWorkoutAsync()
        await recorder?.finish(with: workout)
      } else {
        // 폰이 기록을 저장한다.
        b.discardWorkout()
      }
    } catch {
      log.error("finish failed: \(error.localizedDescription, privacy: .public)")
    }
  }

  // MARK: Phone

  private func handlePhone(_ command: PhoneLink.Command, issuedAt: Date) {
    // 폰이 시작한 러닝만 폰이 조작한다. 지난 러닝 때 보낸 명령이 늦게 닿으면 버린다.
    guard source == .phone, let startedAt, issuedAt >= startedAt.addingTimeInterval(-2) else { return }
    switch command {
    case .pause: pause(notifyPhone: false)
    case .resume: resume(notifyPhone: false)
    case .stop: Task { await stop(notifyPhone: false) }
    }
  }

  private func applyPhoneSync(_ sync: PhoneLink.Sync) {
    guard source == .phone, isActive else { return }
    distanceM = sync.distanceM
    paceSecPerKm = sync.paceSecPerKm
    phoneClock = (sync.elapsedSec, sync.receivedAt)
  }

  // MARK: Live data

  fileprivate func apply(_ reading: LiveReading) {
    guard isActive else { return }
    if let value = reading.bpm {
      bpm = Int(value.rounded())
      link.sendHeartRate(value)
    }
    if let kcal = reading.kcal { calories = Int(kcal.rounded()) }
    // 폰이 시작한 러닝은 폰이 보낸 거리·페이스를 보여 준다. 아직 못 받았으면 워치 값을 쓴다.
    guard source == .watch || phoneClock == nil else { return }
    if let d = reading.distanceM { distanceM = d }
    if let v = reading.speedMps, v > 0 { paceSecPerKm = 1000 / v }
  }

  fileprivate func sessionDidChange(to state: HKWorkoutSessionState) {
    // 시스템이 멈추거나 다시 움직인 경우(예: 측면 버튼)에도 화면이 따라가게 한다.
    guard session != nil else { return }
    switch state {
    case .running where phase == .paused: phase = .running
    case .paused where phase == .running: phase = .paused
    default: break
    }
  }

  // MARK: Helpers

  private func requestAuthorization() async throws {
    let share: Set<HKSampleType> = [
      .workoutType(),
      HKQuantityType(.heartRate),
      HKQuantityType(.activeEnergyBurned),
      HKQuantityType(.distanceWalkingRunning),
      HKSeriesType.workoutRoute(),
    ]
    let read: Set<HKObjectType> = [
      .workoutType(),
      HKQuantityType(.heartRate),
      HKQuantityType(.activeEnergyBurned),
      HKQuantityType(.distanceWalkingRunning),
      HKQuantityType(.runningSpeed),
      HKQuantityType(.stepCount),
      HKSeriesType.workoutRoute(),
    ]
    try await healthStore.requestAuthorization(toShare: share, read: read)
  }

  private func clearSession() {
    session = nil
    builder = nil
    route = nil
    startedAt = nil
    phoneClock = nil
  }

  private func resetMetrics() {
    bpm = nil
    distanceM = 0
    paceSecPerKm = nil
    cadenceSpm = nil
    calories = 0
  }
}

/// 빌더가 모은 값 한 묶음. 델리게이트 스레드에서 읽어 메인으로 넘긴다.
private struct LiveReading {
  var bpm: Double?
  var distanceM: Double?
  var speedMps: Double?
  var kcal: Double?

  init(builder: HKLiveWorkoutBuilder, types: Set<HKSampleType>) {
    for case let type as HKQuantityType in types {
      guard let stats = builder.statistics(for: type) else { continue }
      switch type {
      case HKQuantityType(.heartRate):
        bpm = stats.mostRecentQuantity()?.doubleValue(for: .count().unitDivided(by: .minute()))
      case HKQuantityType(.distanceWalkingRunning):
        distanceM = stats.sumQuantity()?.doubleValue(for: .meter())
      case HKQuantityType(.runningSpeed):
        speedMps = stats.mostRecentQuantity()?.doubleValue(for: .meter().unitDivided(by: .second()))
      case HKQuantityType(.activeEnergyBurned):
        kcal = stats.sumQuantity()?.doubleValue(for: .kilocalorie())
      default:
        break
      }
    }
  }
}

extension WorkoutController: HKWorkoutSessionDelegate, HKLiveWorkoutBuilderDelegate {
  nonisolated func workoutSession(_ workoutSession: HKWorkoutSession,
                                  didChangeTo toState: HKWorkoutSessionState,
                                  from fromState: HKWorkoutSessionState,
                                  date: Date) {
    Task { @MainActor in self.sessionDidChange(to: toState) }
  }

  nonisolated func workoutSession(_ workoutSession: HKWorkoutSession, didFailWithError error: Error) {
    Logger(subsystem: "WatchApp", category: "Workout")
      .error("session failed: \(error.localizedDescription, privacy: .public)")
  }

  nonisolated func workoutBuilder(_ workoutBuilder: HKLiveWorkoutBuilder,
                                  didCollectDataOf collectedTypes: Set<HKSampleType>) {
    let reading = LiveReading(builder: workoutBuilder, types: collectedTypes)
    Task { @MainActor in self.apply(reading) }
  }

  nonisolated func workoutBuilderDidCollectEvent(_ workoutBuilder: HKLiveWorkoutBuilder) {}
}

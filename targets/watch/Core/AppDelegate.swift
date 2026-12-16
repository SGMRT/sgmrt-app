//
//  AppDelegate.swift
//  app
//
//  Created by 정윤석 on 11/11/25.
//

import HealthKit
import WatchKit

@MainActor
final class AppDelegate: NSObject, WKApplicationDelegate {
  private let link = PhoneLink()
  lazy var workout = WorkoutController(link: link)

  func applicationDidFinishLaunching() {
    link.activate()
    _ = workout
  }

  /// 폰이 `startWatchApp(toHandle:)` 로 앱을 깨우면 불린다. 폰 러닝에 맞춰 운동을 시작한다.
  func handle(_ workoutConfiguration: HKWorkoutConfiguration) {
    Task { await workout.start(source: .phone, configuration: workoutConfiguration) }
  }
}

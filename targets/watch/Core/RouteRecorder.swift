//
//  RouteRecorder.swift
//  app
//
//  Created by 정윤석 on 11/11/25.
//

import Foundation
import CoreLocation
import HealthKit
import os

/// 워치에서 시작한 러닝의 경로를 모아 운동에 붙인다.
final class RouteRecorder: NSObject, CLLocationManagerDelegate {
  private let log = Logger(subsystem: "WatchApp", category: "Route")
  private let healthStore: HKHealthStore
  private var builder: HKWorkoutRouteBuilder?
  private let lm = CLLocationManager()
  private var buf: [CLLocation] = []
  private var isActive = false
  /// 받은 점이 하나라도 있는가. 없으면 경로를 붙이지 않는다.
  private var hasPoints = false

  private var lastAltitude: Double?
  private(set) var totalAscent: Double = 0
  private(set) var totalDescent: Double = 0

  init(healthStore: HKHealthStore) {
    self.healthStore = healthStore
    super.init()
    lm.delegate = self
  }

  func start() {
    guard !isActive else { return }
    isActive = true
    builder = HKWorkoutRouteBuilder(healthStore: healthStore, device: .local())

    lm.activityType = .fitness
    lm.desiredAccuracy = kCLLocationAccuracyBest
    lm.distanceFilter = 5

    switch lm.authorizationStatus {
    case .notDetermined:
      lm.requestWhenInUseAuthorization()
    case .authorizedWhenInUse, .authorizedAlways:
      lm.startUpdatingLocation()
    default:
      log.info("location not authorized; route will be empty")
    }
  }

  func stopCollecting() {
    guard isActive else { return }
    isActive = false
    lm.stopUpdatingLocation()
  }

  /// 운동이 저장된 뒤(= finishWorkout 결과) 경로를 마감해 운동에 붙인다.
  func finish(with workout: HKWorkout) async {
    guard let builder else { return }
    guard hasPoints else {
      // 실내나 위치 권한이 없을 때. 빈 경로는 HealthKit 이 거절하므로 버린다.
      builder.discard()
      self.builder = nil
      return
    }
    do {
      if !buf.isEmpty {
        let batch = buf
        buf.removeAll()
        try await builder.insertRouteDataAsync(batch)
      }
      let meta: [String: Any] = [
        HKMetadataKeyElevationAscended: HKQuantity(unit: .meter(), doubleValue: totalAscent),
        HKMetadataKeyElevationDescended: HKQuantity(unit: .meter(), doubleValue: totalDescent),
      ]
      _ = try await builder.finishRouteAsync(with: workout, metadata: meta)
      self.builder = nil
    } catch {
      log.error("finish route failed: \(error.localizedDescription, privacy: .public)")
    }
  }

  // MARK: CLLocationManagerDelegate

  func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
    guard isActive else { return }
    switch manager.authorizationStatus {
    case .authorizedWhenInUse, .authorizedAlways:
      lm.startUpdatingLocation()
    default:
      break
    }
  }

  func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
    guard isActive else { return }
    // 정확도를 모르거나 50m보다 나쁜 점은 버린다.
    let good = locations.filter { $0.horizontalAccuracy >= 0 && $0.horizontalAccuracy <= 50 }
    guard !good.isEmpty else { return }
    hasPoints = true
    buf.append(contentsOf: good)

    for loc in good {
      let alt = loc.altitude
      if let last = lastAltitude {
        let delta = alt - last
        if delta >= 0.5 { totalAscent += delta }     // 0.5m 이상 오르내림만 센다
        else if delta <= -0.5 { totalDescent -= delta }
      }
      lastAltitude = alt
    }

    if buf.count >= 20 {
      let batch = buf
      buf.removeAll()
      builder?.insertRouteData(batch) { [log] _, error in
        if let error { log.error("insertRouteData failed: \(error.localizedDescription, privacy: .public)") }
      }
    }
  }
}

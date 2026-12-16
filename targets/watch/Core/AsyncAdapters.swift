//
//  AsyncAdapters.swift
//  app
//
//  Created by 정윤석 on 11/12/25.
//

import HealthKit
import CoreLocation

/// 완료 핸들러 API를 async 로 감싼다. watchOS 9 에는 결과를 바로 돌려주는 async 판이 없다.
extension HKLiveWorkoutBuilder {
  func finishWorkoutAsync() async throws -> HKWorkout {
    try await withCheckedThrowingContinuation { cont in
      finishWorkout { workout, error in
        if let error { cont.resume(throwing: error) }
        else if let workout { cont.resume(returning: workout) }
        else { cont.resume(throwing: HKAdapterError.empty("finishWorkout")) }
      }
    }
  }
}

extension HKWorkoutRouteBuilder {
  func insertRouteDataAsync(_ locations: [CLLocation]) async throws {
    try await withCheckedThrowingContinuation { (cont: CheckedContinuation<Void, Error>) in
      insertRouteData(locations) { success, error in
        if let error { cont.resume(throwing: error) }
        else if success { cont.resume() }
        else { cont.resume(throwing: HKAdapterError.empty("insertRouteData")) }
      }
    }
  }

  func finishRouteAsync(with workout: HKWorkout, metadata: [String: Any]? = nil) async throws -> HKWorkoutRoute {
    try await withCheckedThrowingContinuation { cont in
      finishRoute(with: workout, metadata: metadata) { route, error in
        if let error { cont.resume(throwing: error) }
        else if let route { cont.resume(returning: route) }
        else { cont.resume(throwing: HKAdapterError.empty("finishRoute")) }
      }
    }
  }
}

enum HKAdapterError: LocalizedError {
  case empty(String)
  var errorDescription: String? {
    switch self {
    case let .empty(call): return "\(call) returned no result"
    }
  }
}

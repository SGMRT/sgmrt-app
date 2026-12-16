//
//  Formatter.swift
//  app
//
//  Created by 정윤석 on 11/12/25.
//

import Foundation

func formatHMS(_ t: TimeInterval) -> String {
  let s = max(0, Int(t)), h = s / 3600, m = (s % 3600) / 60, sec = s % 60
  return String(format: "%02d:%02d:%02d", h, m, sec)
}

/// 한 시간이 안 되면 분:초만(좁은 칸용)
func formatElapsedShort(_ t: TimeInterval) -> String {
  let s = max(0, Int(t))
  return s < 3600 ? String(format: "%02d:%02d", s / 60, s % 60) : formatHMS(t)
}

func formatDistanceKm(_ meters: Double) -> String {
  String(format: "%.2f", max(0, meters) / 1000)
}

/// 폰 앱과 같은 페이스 형식(8’23”)
func formatPaceText(_ secPerKm: Double?) -> String {
  guard let v = secPerKm, v.isFinite, v > 0, v < 60 * 60 else { return "--’--”" }
  let total = Int(v.rounded())
  return String(format: "%d\u{2019}%02d\u{201D}", total / 60, total % 60)
}

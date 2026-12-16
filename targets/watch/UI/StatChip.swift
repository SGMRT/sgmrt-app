//
//  StatChip.swift
//  app
//
//  Created by 정윤석 on 11/12/25.
//

import SwiftUI

/// 아이콘 + 값. 러닝 화면 아래 줄과 완료 화면이 같이 쓴다.
struct StatChip: View {
  enum Icon {
    /// 시안 SVG
    case heart, bolt
    /// 시안에 없는 것은 같은 자리에 같은 색 SF Symbol
    case clock, flame, cadence

    @ViewBuilder fileprivate var image: some View {
      switch self {
      case .heart:
        Image("ic_heart").offset(x: 0.56, y: 1.26)
      case .bolt:
        Image("ic_bolt").offset(x: -0.08, y: -0.08)
      case .clock:
        symbol("timer")
      case .flame:
        symbol("flame.fill")
      case .cadence:
        symbol("figure.run")
      }
    }

    private func symbol(_ name: String) -> some View {
      Image(systemName: name)
        .font(.system(size: 15, weight: .semibold))
        .foregroundStyle(.brand)
    }
  }

  let icon: Icon
  let text: String
  /// 값 뒤에 작게 붙는 단위(kcal, spm)
  var unit: String? = nil
  let accessibilityLabel: String

  var body: some View {
    HStack(spacing: 2) {
      icon.image
        .frame(width: 24, height: 24)
        .accessibilityHidden(true)
      label
        .tracking(-0.6)
        .monospacedDigit()
        .singleLine(scale: 0.7)
        .lineBox(16)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("\(accessibilityLabel) \(text)\(unit.map { " \($0)" } ?? "")")
  }

  private var label: Text {
    let value = Text(text)
      .font(.spoqa(.regular, size: 16))
      .foregroundColor(.white)
    guard let unit else { return value }
    return value + Text(" " + unit)
      .font(.spoqa(.regular, size: 12))
      .foregroundColor(.gray60)
  }
}

//
//  StatChip.swift
//  app
//
//  Created by 정윤석 on 11/12/25.
//

import SwiftUI

/// 러닝 화면 아래 줄의 아이콘 + 값
struct StatChip: View {
  enum Icon {
    case heart, bolt

    var asset: String {
      switch self {
      case .heart: return "ic_heart"
      case .bolt: return "ic_bolt"
      }
    }

    /// 24pt 상자 안에서 시안이 놓은 자리
    var offset: CGSize {
      switch self {
      case .heart: return CGSize(width: 0.56, height: 1.26)
      case .bolt: return CGSize(width: -0.08, height: -0.08)
      }
    }
  }

  let icon: Icon
  let text: String
  let accessibilityLabel: String

  var body: some View {
    HStack(spacing: 2) {
      Image(icon.asset)
        .offset(icon.offset)
        .frame(width: 24, height: 24)
        .accessibilityHidden(true)
      Text(text)
        .font(.spoqa(.regular, size: 16))
        .tracking(-0.6)
        .monospacedDigit()
        .foregroundStyle(.white)
        .singleLine(scale: 0.8)
        .lineBox(16)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("\(accessibilityLabel) \(text)")
  }
}

//
//  Typography.swift
//  app
//
//  Created by 정윤석 on 11/12/25.
//

import SwiftUI

extension View {
  /// 한 줄 글자를 피그마 글자 상자 높이(글자 크기 × 줄 높이 배수)에 맞춘다.
  func lineBox(_ fontSize: CGFloat, multiple: CGFloat = 1.5) -> some View {
    frame(height: fontSize * multiple)
  }

  /// 한 줄 고정 + 넘치면 줄여서 맞춤
  func singleLine(scale: CGFloat = 0.8) -> some View {
    self
      .lineLimit(1)
      .minimumScaleFactor(scale)
      .allowsTightening(true)
  }
}

//
//  WatchScreen.swift
//  app
//

import SwiftUI

/// 러닝 화면(피그마 7701:21679)과 같은 여백·배경. 시작·조작 화면도 이 틀을 쓴다.
struct WatchScreen<Content: View>: View {
  @ViewBuilder let content: Content

  var body: some View {
    content
      .padding(.horizontal, 7)
      // 시안은 상태 막대 바로 아래(40mm 에서 31pt)에서 시작한다. 안전 영역 위쪽보다 5pt 높다.
      .padding(.top, -5)
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
      .background(Color.black.ignoresSafeArea())
  }
}

/// 맨 위 한 줄. 러닝 화면의 경과 시간 자리다.
struct HeaderText: View {
  let text: String
  var color: Color = .gray40

  var body: some View {
    Text(text)
      .font(.spoqa(.regular, size: 16))
      .tracking(-0.6)
      .monospacedDigit()
      .foregroundStyle(color)
      .singleLine()
      .lineBox(16)
  }
}

/// 위아래 묶음을 가르는 1pt 선
struct LineDivider: View {
  var body: some View {
    Rectangle()
      .fill(.border)
      .frame(height: 1)
      .accessibilityHidden(true)
  }
}

/// 작은 회색 안내 글
struct CaptionText: View {
  let text: String

  var body: some View {
    Text(text)
      .font(.spoqa(.regular, size: 12))
      .tracking(-0.6)
      .foregroundStyle(.gray60)
      .multilineTextAlignment(.center)
      .fixedSize(horizontal: false, vertical: true)
  }
}

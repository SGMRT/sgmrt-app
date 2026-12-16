//
//  StartPage.swift
//  app
//
//  Created by 정윤석 on 11/12/25.
//

import SwiftUI

/// 워치에서 바로 시작하는 화면. 가운데 버튼은 폰 탭 막대의 러닝 시작 버튼과 같은 모양이다.
struct StartPage: View {
  @EnvironmentObject var workout: WorkoutController
  @State private var isStarting = false

  var body: some View {
    WatchScreen {
      VStack(spacing: 11) {
        HeaderText(text: "솔로 러닝")

        Button(action: start) {
          ZStack {
            Capsule().fill(.brand)
            if isStarting {
              ProgressView().tint(.black)
            } else {
              Image(systemName: "play.fill")
                .font(.system(size: 30, weight: .bold))
                .foregroundStyle(.black)
            }
          }
          // 폰 탭 막대 버튼과 같은 가로세로 비율
          .frame(width: 104, height: 76)
        }
        .buttonStyle(.plain)
        .disabled(isStarting)
        .accessibilityLabel("러닝 시작")

        VStack(spacing: 10) {
          LineDivider()
          CaptionText(text: "폰에서 시작해도 함께 기록돼요")
        }
      }
    }
  }

  private func start() {
    isStarting = true
    Task {
      await workout.start(source: .watch)
      isStarting = false
    }
  }
}

//
//  ControlPage.swift
//  app
//
//  Created by 정윤석 on 11/11/25.
//

import SwiftUI

/// 일시정지·재개·종료. 폰에서 시작한 러닝도 여기서 조작하면 폰 러닝이 같이 움직인다.
struct ControlPage: View {
  @EnvironmentObject var workout: WorkoutController
  /// 조작한 뒤 기록 화면으로 돌아가게 한다.
  let onDone: () -> Void
  @State private var confirmingStop = false

  private var isPaused: Bool { workout.phase == .paused }

  var body: some View {
    HStack(spacing: 12) {
      ControlButton(icon: isPaused ? "play.fill" : "pause.fill",
                    label: isPaused ? "재개" : "일시정지",
                    color: .brand) {
        if isPaused { workout.resume() } else { workout.pause() }
        onDone()
      }
      ControlButton(icon: "stop.fill", label: "종료", color: .red) {
        confirmingStop = true
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .background(Color.black.ignoresSafeArea())
    .confirmationDialog("러닝을 종료할까요?", isPresented: $confirmingStop, titleVisibility: .visible) {
      Button("종료", role: .destructive) { workout.stop() }
      Button("계속 러닝", role: .cancel) {}
    } message: {
      Text("500m 이하의 러닝은 저장되지 않아요")
    }
  }
}

private struct ControlButton: View {
  let icon: String
  let label: String
  let color: Color
  let action: () -> Void

  var body: some View {
    Button(action: action) {
      VStack(spacing: 6) {
        Image(systemName: icon)
          .font(.system(size: 24, weight: .semibold))
          .foregroundStyle(color)
          .frame(width: 64, height: 48)
          .background(RoundedRectangle(cornerRadius: 14).fill(color.opacity(0.18)))
        Text(label)
          .font(.spoqa(.regular, size: 12))
          .foregroundStyle(.gray40)
      }
    }
    .buttonStyle(.plain)
  }
}

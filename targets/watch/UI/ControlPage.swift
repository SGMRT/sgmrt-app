//
//  ControlPage.swift
//  app
//
//  Created by 정윤석 on 11/11/25.
//

import SwiftUI
import WatchKit

/// 일시정지·이어서 러닝·러닝 종료. 폰에서 시작한 러닝도 여기서 조작하면 폰 러닝이 같이 움직인다.
/// 글은 폰 러닝 화면과 같은 말을 쓴다.
struct ControlPage: View {
  @EnvironmentObject var workout: WorkoutController
  /// 종료 확인을 띄웠는지. 페이지를 넘기면 RunPager 가 닫는다.
  @Binding var confirmingStop: Bool
  /// 조작한 뒤 기록 화면으로 돌아가게 한다.
  let onDone: () -> Void

  private var isPaused: Bool { workout.phase == .paused }

  var body: some View {
    WatchScreen {
      if confirmingStop {
        StopConfirm(note: stopNote,
                    onCancel: { confirmingStop = false },
                    onStop: {
                      WKInterfaceDevice.current().play(.stop)
                      workout.stop()
                    })
      } else {
        controls
      }
    }
    .animation(.easeOut(duration: 0.15), value: confirmingStop)
  }

  private var controls: some View {
    VStack(spacing: 11) {
      if isPaused {
        HeaderText(text: "일시정지 중", color: .brand)
      } else {
        TimelineView(.periodic(from: .now, by: 1)) { ctx in
          HeaderText(text: formatHMS(workout.elapsed(at: ctx.date)))
        }
      }

      HStack(spacing: 10) {
        if isPaused {
          ControlButton(icon: "play.fill", label: "이어서 러닝",
                        fill: .brand, tint: .black) {
            WKInterfaceDevice.current().play(.start)
            workout.resume()
            onDone()
          }
        } else {
          ControlButton(icon: "pause.fill", label: "일시정지",
                        fill: Color.brand.opacity(0.2), tint: .brand) {
            WKInterfaceDevice.current().play(.stop)
            workout.pause()
            onDone()
          }
        }
        ControlButton(icon: "stop.fill", label: "러닝 종료",
                      fill: Color.danger.opacity(0.2), tint: .danger) {
          confirmingStop = true
        }
      }
    }
  }

  /// 폰 저장 기준과 같다(500m 미만은 저장하지 않는다).
  private var stopNote: String {
    if workout.distanceM < 500 { return "500m 이하의 러닝은\n저장되지 않아요" }
    return workout.source == .phone ? "폰에 기록이 저장돼요" : "폰 앱을 열면\n기록에 추가돼요"
  }
}

private struct ControlButton: View {
  let icon: String
  let label: String
  let fill: Color
  let tint: Color
  let action: () -> Void

  var body: some View {
    Button(action: action) {
      VStack(spacing: 4) {
        RoundedRectangle(cornerRadius: 20)
          .fill(fill)
          .frame(height: 76)
          .overlay(
            Image(systemName: icon)
              .font(.system(size: 26, weight: .bold))
              .foregroundStyle(tint)
          )
        Text(label)
          .font(.spoqa(.regular, size: 12))
          .tracking(-0.6)
          .foregroundStyle(.gray40)
          .singleLine()
          .lineBox(12)
      }
    }
    .buttonStyle(.plain)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(label)
    .accessibilityAddTraits(.isButton)
  }
}

/// 종료 확인. 시스템 확인창 대신 같은 글꼴·색으로 그린다.
private struct StopConfirm: View {
  let note: String
  let onCancel: () -> Void
  let onStop: () -> Void

  var body: some View {
    VStack(spacing: 11) {
      VStack(spacing: 4) {
        Text("러닝을 종료할까요?")
          .font(.spoqa(.bold, size: 16))
          .tracking(-0.6)
          .foregroundStyle(.white)
          .singleLine()
          .lineBox(16)
        CaptionText(text: note)
      }

      HStack(spacing: 8) {
        ConfirmButton(label: "취소", fill: .gray80, text: .white, action: onCancel)
        ConfirmButton(label: "종료", fill: .danger, text: .white, action: onStop)
      }
    }
  }
}

private struct ConfirmButton: View {
  let label: String
  let fill: Color
  let text: Color
  let action: () -> Void

  var body: some View {
    Button(action: action) {
      Text(label)
        .font(.spoqa(.bold, size: 14))
        .tracking(-0.6)
        .foregroundStyle(text)
        .singleLine()
        .frame(maxWidth: .infinity, minHeight: 40)
        .background(Capsule().fill(fill))
    }
    .buttonStyle(.plain)
  }
}

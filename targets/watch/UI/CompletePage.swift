//
//  CompletePage.swift
//  app
//
//  Created by 정윤석 on 11/12/25.
//

import SwiftUI
import WatchKit

/// 워치에서 끝낸 러닝의 결과. 첫 화면은 러닝 화면과 같은 배치이고, 돌리면 나머지 기록과 확인 버튼이 나온다.
struct CompletePage: View {
  @EnvironmentObject var workout: WorkoutController

  /// 폰 앱이 가져가는 최소 거리. 폰 기록 저장 기준과 같다.
  private static let importableDistanceM: Double = 500

  private var summary: WorkoutController.Summary {
    workout.summary ?? .init(distanceM: 0, elapsed: 0, paceSecPerKm: nil, cadenceSpm: nil, calories: 0)
  }

  private var importNote: String {
    summary.distanceM >= Self.importableDistanceM
      ? "폰 앱을 열면 기록에 추가돼요"
      : "500m 이하라 기록에 추가되지 않아요"
  }

  var body: some View {
    ScrollView(.vertical, showsIndicators: false) {
      VStack(spacing: 11) {
        VStack(spacing: 6) {
          HStack(spacing: 4) {
            Image(systemName: "checkmark.circle.fill")
              .font(.system(size: 14, weight: .semibold))
              .foregroundStyle(.brand)
              .accessibilityHidden(true)
            HeaderText(text: "러닝 완료")
              .fixedSize()
          }
          DistanceHero(distanceM: summary.distanceM)
        }

        VStack(spacing: 10) {
          LineDivider()
          VStack(spacing: 8) {
            HStack(spacing: 0) {
              StatChip(icon: .clock, text: formatElapsedShort(summary.elapsed),
                       accessibilityLabel: "시간")
              StatChip(icon: .bolt, text: formatPaceText(summary.paceSecPerKm),
                       accessibilityLabel: "페이스")
            }
            HStack(spacing: 0) {
              StatChip(icon: .flame, text: "\(summary.calories)", unit: "kcal",
                       accessibilityLabel: "칼로리")
              StatChip(icon: .cadence, text: summary.cadenceSpm.map(String.init) ?? "--", unit: "spm",
                       accessibilityLabel: "케이던스")
            }
          }
          .padding(.horizontal, 4)
          LineDivider()
        }

        CaptionText(text: importNote)

        Button(action: workout.dismissSummary) {
          Text("확인")
            .font(.spoqa(.bold, size: 14))
            .tracking(-0.6)
            .foregroundStyle(.black)
            .frame(maxWidth: .infinity, minHeight: 40)
            .background(Capsule().fill(.brand))
        }
        .buttonStyle(.plain)
        .padding(.bottom, 4)
      }
      .padding(.horizontal, 7)
      .padding(.top, -5)
    }
    .background(Color.black.ignoresSafeArea())
    .onAppear { WKInterfaceDevice.current().play(.success) }
  }
}

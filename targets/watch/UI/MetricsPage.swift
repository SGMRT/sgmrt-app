//
//  MetricsPage.swift
//  app
//
//  Created by 정윤석 on 11/11/25.
//

import SwiftUI

/// 러닝 중 화면. 피그마 "Apple Watch 40mm - 1"(7701:21679)
struct MetricsPage: View {
  @EnvironmentObject var workout: WorkoutController

  var body: some View {
    VStack(spacing: 11) {
      VStack(spacing: 6) {
        TimelineView(.periodic(from: .now, by: 1)) { ctx in
          Text(formatHMS(workout.elapsed(at: ctx.date)))
            .font(.spoqa(.regular, size: 16))
            .tracking(-0.6)
            .monospacedDigit()
            .foregroundStyle(.gray40)
            .lineBox(16)
        }

        VStack(spacing: 2) {
          Text(formatDistanceKm(workout.distanceM))
            .font(.spoqa(.bold, size: 50))
            .tracking(-0.6)
            .monospacedDigit()
            .foregroundStyle(.brand)
            .singleLine(scale: 0.6)
            // 시안의 글자 상자는 46pt 로 글자보다 낮다. 줄이지 말고 상자 밖으로 넘치게 둔다.
            .fixedSize(horizontal: false, vertical: true)
            .frame(height: 46)

          Text("킬로미터")
            .font(.spoqa(.regular, size: 12))
            .tracking(-0.6)
            .foregroundStyle(.gray60)
            .lineBox(12)
        }
      }

      VStack(spacing: 10) {
        Rectangle()
          .fill(.border)
          .frame(height: 1)

        HStack(spacing: 0) {
          StatChip(icon: .heart,
                   text: workout.bpm.map(String.init) ?? "--",
                   accessibilityLabel: "심박")
          StatChip(icon: .bolt,
                   text: formatPaceText(workout.paceSecPerKm),
                   accessibilityLabel: "페이스")
        }
        .padding(.horizontal, 4)
      }
    }
    .padding(.horizontal, 7)
    // 시안은 상태 막대 바로 아래(40mm 에서 31pt)에서 시작한다. 안전 영역 위쪽보다 5pt 높다.
    .padding(.top, -5)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
    .background(Color.black.ignoresSafeArea())
  }
}

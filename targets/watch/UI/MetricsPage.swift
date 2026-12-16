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
    WatchScreen {
      VStack(spacing: 11) {
        VStack(spacing: 6) {
          TimelineView(.periodic(from: .now, by: 1)) { ctx in
            HeaderText(text: formatHMS(workout.elapsed(at: ctx.date)))
          }
          DistanceHero(distanceM: workout.distanceM)
        }

        VStack(spacing: 10) {
          LineDivider()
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
    }
  }
}

/// 큰 거리 숫자 + "킬로미터". 러닝 화면과 완료 화면이 같이 쓴다.
struct DistanceHero: View {
  let distanceM: Double

  var body: some View {
    VStack(spacing: 2) {
      Text(formatDistanceKm(distanceM))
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
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("거리 \(formatDistanceKm(distanceM)) 킬로미터")
  }
}

//
//  CompletePage.swift
//  app
//
//  Created by 정윤석 on 11/12/25.
//

import SwiftUI
import WatchKit

struct CompletePage: View {
  @EnvironmentObject var workout: WorkoutController

  /// 폰 앱이 가져가는 최소 거리. 폰 기록 저장 기준과 같다.
  private static let importableDistanceM: Double = 500

  private var summary: WorkoutController.Summary {
    workout.summary ?? .init(distanceM: 0, elapsed: 0, paceSecPerKm: nil, cadenceSpm: nil, calories: 0)
  }

  private var statItems: [StatsGrid.Item] {
    var arr: [StatsGrid.Item] = [
      .init(icon: "clock.fill", label: "시간", value: formatElapsedShort(summary.elapsed), valueColor: .white),
      .init(icon: "bolt.fill", label: "페이스", value: formatPaceText(summary.paceSecPerKm), valueColor: .white),
    ]
    if let c = summary.cadenceSpm {
      arr.append(.init(icon: "figure.run", label: "케이던스", value: "\(c) spm", valueColor: .white))
    }
    arr.append(.init(icon: "flame.fill", label: "칼로리", value: "\(summary.calories) kcal", valueColor: .orange))
    return arr
  }

  private var importNote: String {
    summary.distanceM >= Self.importableDistanceM
      ? "폰 앱을 열면 기록에 추가돼요"
      : "500m 이하라 기록에 추가되지 않아요"
  }

  var body: some View {
    ScrollView(.vertical, showsIndicators: false) {
      VStack(spacing: 10) {
        VStack(spacing: 8) {
          Image(systemName: "checkmark.circle.fill")
            .font(.system(size: 36, weight: .medium))
            .foregroundStyle(.brand)
            .accessibilityHidden(true)

          Text("러닝 완료")
            .font(.spoqa(.bold, size: 18))
            .foregroundStyle(.white)
            .singleLine()
        }
        .padding(.top, 6)
        .onAppear { WKInterfaceDevice.current().play(.success) }

        Text(formatDistanceKm(summary.distanceM) + " km")
          .font(.spoqa(.bold, size: 40))
          .foregroundStyle(.brand)
          .monospacedDigit()
          .singleLine(scale: 0.6)

        Text(importNote)
          .font(.spoqa(.regular, size: 12))
          .foregroundStyle(.gray40)
          .multilineTextAlignment(.center)

        DividerLine()

        StatsGrid(items: statItems)
          .padding(.horizontal, 6)
          .padding(.bottom, 10)

        Button(action: workout.dismissSummary) {
          HStack(spacing: 6) {
            Image(systemName: "chevron.left")
              .font(.system(size: 12, weight: .semibold))
            Text("처음으로")
              .font(.spoqa(.regular, size: 14))
          }
          .foregroundStyle(.black)
          .frame(maxWidth: .infinity, minHeight: 36)
          .background(RoundedRectangle(cornerRadius: 10).fill(Color.brand))
        }
        .buttonStyle(.plain)
      }
      .padding(.horizontal, 10)
      .padding(.vertical, 2)
    }
    .background(Color.black.ignoresSafeArea())
  }
}

// MARK: - Subviews

private struct DividerLine: View {
  var body: some View {
    Rectangle()
      .fill(Color.border)
      .frame(height: 1)
      .padding(.horizontal, 8)
      .accessibilityHidden(true)
  }
}

private struct StatsGrid: View {
  struct Item: Identifiable, Equatable {
    let id = UUID()
    let icon: String
    let label: String
    let value: String
    let valueColor: Color
  }

  let items: [Item]

  private var paddedItems: [Item?] {
    var arr = items.map { Optional($0) }
    if arr.count == 3 { arr.append(nil) }
    if arr.count == 1 { arr.append(nil) }
    return arr
  }

  private let columns = [
    GridItem(.flexible(), spacing: 8, alignment: .top),
    GridItem(.flexible(), spacing: 8, alignment: .top)
  ]

  var body: some View {
    LazyVGrid(columns: columns, alignment: .center, spacing: 8) {
      ForEach(Array(paddedItems.enumerated()), id: \.offset) { _, maybeItem in
        if let item = maybeItem {
          StatTile(item: item).frame(maxWidth: .infinity)
        } else {
          Color.clear.frame(height: 0)
        }
      }
    }
  }
}

private struct StatTile: View {
  let item: StatsGrid.Item
  var body: some View {
    VStack(alignment: .center, spacing: 4) {
      HStack(spacing: 4) {
        Image(systemName: item.icon)
          .font(.system(size: 12, weight: .semibold))
          .foregroundStyle(.brand)
          .accessibilityHidden(true)

        Text(item.label)
          .font(.spoqa(.regular, size: 12))
          .foregroundStyle(.gray60)
          .singleLine(scale: 0.7)
      }

      Text(item.value)
        .font(.spoqa(.bold, size: 16))
        .foregroundStyle(item.valueColor)
        .monospacedDigit()
        .singleLine(scale: 0.6)
        .frame(maxWidth: .infinity)
    }
    .padding(.horizontal, 4)
    .padding(.vertical, 6)
    .background(
      RoundedRectangle(cornerRadius: 10)
        .fill(Color.black.opacity(0.25))
        .overlay(
          RoundedRectangle(cornerRadius: 10)
            .stroke(Color.border, lineWidth: 1)
        )
    )
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("\(item.label) \(item.value)")
  }
}

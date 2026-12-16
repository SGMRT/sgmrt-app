//
//  StartPage.swift
//  app
//
//  Created by 정윤석 on 11/12/25.
//

import SwiftUI

struct StartPage: View {
  @EnvironmentObject var workout: WorkoutController
  @State private var isStarting = false

  var body: some View {
    Button {
      isStarting = true
      Task {
        await workout.start(source: .watch)
        isStarting = false
      }
    } label: {
      ZStack {
        Circle()
          .fill(.brand)
          .frame(width: 120, height: 120)
        Image(systemName: "play.fill")
          .font(.system(size: 40, weight: .bold))
          .foregroundStyle(.black)
      }
    }
    .buttonStyle(.plain)
    .disabled(isStarting)
    .accessibilityLabel("러닝 시작")
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .background(Color.black.ignoresSafeArea())
  }
}

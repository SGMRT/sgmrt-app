//
//  PagerView.swift
//  app
//
//  Created by 정윤석 on 11/11/25.
//

import SwiftUI

struct PagerView: View {
  @EnvironmentObject var workout: WorkoutController

  var body: some View {
    switch workout.phase {
    case .idle:
      StartPage()
    case .ended:
      CompletePage()
    case .running, .paused:
      RunPager()
    }
  }
}

/// 러닝 중: 기록 화면에서 오른쪽으로 쓸면 왼쪽의 조작 화면이 나온다(애플 운동 앱과 같은 배치)
private struct RunPager: View {
  private enum Page { case controls, metrics }
  @State private var page: Page = .metrics
  @State private var confirmingStop = false

  var body: some View {
    TabView(selection: $page) {
      ControlPage(confirmingStop: $confirmingStop, onDone: { page = .metrics })
        .tag(Page.controls)
      MetricsPage().tag(Page.metrics)
    }
    .tabViewStyle(.page(indexDisplayMode: .automatic))
    // 종료 확인을 띄운 채 기록 화면으로 넘겼다가 돌아오면 다시 조작 버튼부터 보이게 한다.
    .onChange(of: page) { newPage in
      if newPage == .metrics { confirmingStop = false }
    }
  }
}

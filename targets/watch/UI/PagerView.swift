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

/// 러닝 중: 오른쪽이 기록, 왼쪽으로 넘기면 조작(운동 앱과 같은 배치)
private struct RunPager: View {
  private enum Page { case controls, metrics }
  @State private var page: Page = .metrics

  var body: some View {
    TabView(selection: $page) {
      ControlPage(onDone: { page = .metrics }).tag(Page.controls)
      MetricsPage().tag(Page.metrics)
    }
    .tabViewStyle(.page(indexDisplayMode: .automatic))
  }
}

import { setTelemetryEnabled } from "@rnmapbox/maps";
import { useHideTabBar } from "@/src/store/tabBar";
import { StyleSheet, useWindowDimensions, View } from "react-native";

import HomeMap from "@/src/components/map/HomeMap";
import WeatherInfo from "@/src/components/map/WeatherInfo";
import { HomeNotices } from "@/src/components/notice/HomeNotices";
import { WelcomeOnboarding } from "@/src/components/onboarding/WelcomOnboarding";
import { ShuffleButton, TabBar, TopBlurView, useTabBarHeight } from "@/src/components/ui";
import { WeeklyGoalCard } from "@/src/features/goal/components/WeeklyGoalCard";
import { WatchWorkoutImporter } from "@/src/features/workoutSync/components/WatchWorkoutImporter";
import { WeeklyGoalSheet } from "@/src/features/goal/components/WeeklyGoalSheet";
import { useWeeklyDistance } from "@/src/features/goal/hooks/useWeeklyDistance";
import { useWeeklyGoal } from "@/src/store/weeklyGoal";
import { useCourseSheet } from "@/src/store/courseSheet";
import {
    CONTROL_PANEL_HEIGHT,
    MAP_CONTROL_LIFT,
} from "@/src/components/map/HomeMap";
import { floatingGap } from "@/src/design-system/tokens/floating";
import { screenGutter } from "@/src/design-system/tokens/layout";
import { mapHeaderHeight } from "@/src/design-system/tokens/layout";
import { darkTheme } from "@/src/design-system/themes/dark";
import { core } from "@/src/design-system/tokens/colors";
import { useSplashUntilLocationReady } from "@/src/features/permission/useSplashUntilLocationReady";
import { BottomSheetModal } from "@gorhom/bottom-sheet";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useRef, useState } from "react";
import {
    CannonConfetti,
    type CannonConfettiMethods,
} from "react-native-fast-confetti";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function Home() {
    const [showListView, setShowListView] = useState(false);

    const confettiRef = useRef<CannonConfettiMethods | null>(null);
    const { height: windowHeight, width: windowWidth } = useWindowDimensions();

    const mapBottomSheetRef = useRef<BottomSheetModal>(null);

    const [showOnboarding, setShowOnboarding] = useState(false);
    const [confettiPlaying, setConfettiPlaying] = useState(false);

    // 코스 시트는 "고스트와 러닝" 이라는 주 행동을 달고 열린다.
    // 그동안 탭 바를 숨긴다. 시트가 화면 아래를 맡고 있는데 탭 바까지 서 있으면
    // 주 행동과 탭이 같은 자리를 두고 겨루고, 실제로 서로 겹쳐 그려졌다.
    const [courseSheetOpen, setCourseSheetOpen] = useState(false);

    const [refreshKey, setRefreshKey] = useState(0);
    const [refreshable, setRefreshable] = useState(false);

    const onShuffle = () => {
        setRefreshKey(refreshKey + 1);
        setRefreshable(false);
    };

    useSplashUntilLocationReady();

    useEffect(() => {
        setTelemetryEnabled(false);
    }, []);

    useEffect(() => {
        const loadWelcome = async () => {
            const welcome = await AsyncStorage.getItem("welcome");

            if (welcome === "true") {
                setShowOnboarding(true);
            }
        };
        loadWelcome();
    }, []);

    const handleCloseOnboarding = useCallback(() => {
        setShowOnboarding(false);
        AsyncStorage.setItem("welcome", "false");
    }, []);

    const { top } = useSafeAreaInsets();

    // 이번 주 목표. 카드가 보여 주고 시트가 고친다.
    const goalSheetRef = useRef<BottomSheetModal>(null);
    const targetKm = useWeeklyGoal((s) => s.targetKm);
    const weekly = useWeeklyDistance();
    const tabBarHeight = useTabBarHeight();

    // 코스 목록 시트도, 코스 상세 시트도 화면 위쪽까지 올라온다.
    // 둘 중 하나라도 열려 있으면 지도 위에 떠 있는 것들은 비킨다.
    const listSheetOpen = useCourseSheet((s) => s.isOpen);

    const sheetOpen = listSheetOpen || courseSheetOpen;
    // 코스 시트가 열리면 탭 바는 물러난다. 시트가 그 자리를 덮는다.
    useHideTabBar(courseSheetOpen);

    return (
        <View style={styles.container}>
            {/* 워치에서만 뛴 러닝을 기록으로 옮긴다. 화면에는 안 보인다. */}
            <WatchWorkoutImporter />
            <TopBlurView>
                <WeatherInfo />
            </TopBlurView>
            {/* 지도 위 윗줄.
                이름은 bottomContainer 지만 실제로는 날씨 띠 바로 아래다.

                목표 카드가 맨 위에 선다. 공지보다 위인 까닭은, 공지는 왔다
                사라지는 것이고 목표는 늘 있는 것이기 때문이다. 늘 있는 것이
                아래에 있으면 공지가 뜰 때마다 목표가 아래로 밀려,
                어제 보던 자리에 오늘은 다른 것이 있다. */}
            {/* 시트가 올라와 있는 동안에는 지도 위 띠가 물러난다.
                시트는 화면 위쪽까지 차오르므로, 그대로 두면 목표 카드와
                공지가 시트 **위에** 겹쳐 떠서 어느 것이 지금 받고 있는
                화면인지 알 수 없다. 떠 있는 것이 둘이면 뒤엣것은 숨는다. */}
            {!sheetOpen && (
                <View
                    style={[
                        styles.topStack,
                        { paddingTop: top + mapHeaderHeight },
                    ]}
                >
                    {/* 목표는 오른쪽 끝에 붙여 세운다. 접히면 44 로
                        줄어드는데, 가로로 늘려 두면 그 44 가 줄 가운데에
                        서서 접은 것이 아니라 다른 자리로 옮겨 간 것처럼
                        보인다. 한쪽 끝을 붙박아야 그 자리에서 자란다. */}
                    <View style={styles.topRow}>
                        <WeeklyGoalCard
                            distanceKm={
                                weekly.isLoading ? null : weekly.distanceKm
                            }
                            targetKm={targetKm}
                            daysLeft={weekly.daysLeft}
                            onPress={() => goalSheetRef.current?.present()}
                        />
                    </View>
                    <HomeNotices />
                </View>
            )}

            <HomeMap
                courseType={"all"}
                showListView={showListView}
                setShowListView={setShowListView}
                mapBottomSheetRef={mapBottomSheetRef}
                refreshKey={refreshKey}
                onRefreshableChange={setRefreshable}
                onCourseSheetChange={setCourseSheetOpen}
            />
            {/* 코스 셔플은 화면 아래 한가운데에 선다.
                탭 바 한가운데의 시작 버튼과 같은 세로줄이다. 지도를
                보다가 "다른 코스" 를 찾는 일은 엄지가 닿는 자리에서
                일어나야 하고, 위쪽 띠에 두면 목표와 자리를 다투며
                지도의 윗부분을 두 겹으로 가린다.

                시트가 올라와 있을 때는 함께 물러난다. 시트 위에 떠
                있으면 어느 것이 지금 받고 있는 화면인지 알 수 없다. */}
            {refreshable && !sheetOpen && !courseSheetOpen && (
                <View
                    style={[
                        styles.bottomCenter,
                        { bottom: tabBarHeight + floatingGap + MAP_CONTROL_LIFT },
                    ]}
                    pointerEvents="box-none"
                >
                    <ShuffleButton onPress={onShuffle} />
                </View>
            )}

            <WeeklyGoalSheet sheetRef={goalSheetRef} />

            {/* react-native-fast-confetti 2.0: v1의 cannonsPositions·blastDuration은
                CannonConfetti.Origin·sprayDuration으로 옮겨졌다. 같은 자리에서 쏘던
                대포 두 대는 한 Origin으로 합쳤다.
                2.0은 쏘기 전에도 조각을 발사 자리에 그려 두어, 셔플 버튼 위에
                작은 점으로 남았다. 쏘는 동안만 보이게 감싼다. */}
            <View
                style={[
                    StyleSheet.absoluteFill,
                    { opacity: confettiPlaying ? 1 : 0 },
                ]}
                pointerEvents="none"
            >
                <CannonConfetti
                    ref={confettiRef}
                    // 색종이는 장식 그래픽이라 면·글자 토큰을 쓰지 않는다.
                    // 강조색만 토큰에서 가져와 Primary 가 바뀌면 함께 따라간다.
                    colors={["#D9D9D9", darkTheme.primary, core.white]}
                    fadeOutOnEnd={true}
                    sprayDuration={800}
                    autoplay={false}
                    onAnimationStart={() => setConfettiPlaying(true)}
                    onAnimationEnd={() => setConfettiPlaying(false)}
                >
                    <CannonConfetti.Origin
                        position={{ x: windowWidth / 2, y: windowHeight - 200 }}
                        count={100}
                    >
                        <CannonConfetti.Flake width={12} height={8} />
                    </CannonConfetti.Origin>
                </CannonConfetti>
            </View>
            {showOnboarding && (
                <WelcomeOnboarding
                    show={showOnboarding}
                    handleClose={handleCloseOnboarding}
                    confettiRef={confettiRef}
                />
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        position: "relative",
    },
    // 줄 사이는 떠 있는 것들이 서로 두는 사이와 같다
    topStack: {
        position: "absolute",
        left: 0,
        right: 0,
        zIndex: 100,
        gap: floatingGap,
    },
    /**
     * 목표가 서는 줄.
     *
     * 오른쪽에 붙인다. 접힐 때 한쪽 끝이 붙박여 있어야 그 자리에서
     * 줄어든 것으로 읽힌다.
     */
    topRow: {
        flexDirection: "row",
        justifyContent: "flex-end",
        paddingHorizontal: screenGutter,
    },
    /**
     * 화면 아래 한가운데에 떠 있는 것이 서는 자리.
     *
     * 가로를 꽉 채우고 가운데 정렬만 한다. 버튼의 폭이 글자에 따라
     * 달라져도 늘 한가운데에 선다.
     */
    /**
     * 셔플 버튼은 왼쪽 위치 버튼과 가운데 줄을 맞춘다.
     *
     * 위치 버튼은 지도 조작 줄(`HomeMap` 의 `CONTROL_PANEL_HEIGHT`)에
     * 선다. 그 줄과 같은 바닥, 같은 높이를 쓰고 그 안에서 세로 가운데에
     * 두어야 두 버튼의 가운데가 한 줄에 놓인다.
     */
    bottomCenter: {
        position: "absolute",
        left: 0,
        right: 0,
        height: CONTROL_PANEL_HEIGHT,
        alignItems: "center",
        justifyContent: "center",
        zIndex: 100,
    },
});

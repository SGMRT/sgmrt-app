import { setTelemetryEnabled } from "@rnmapbox/maps";
import { StyleSheet, useWindowDimensions, View } from "react-native";

import HomeMap from "@/src/components/map/HomeMap";
import WeatherInfo from "@/src/components/map/WeatherInfo";
import { HomeNotices } from "@/src/components/notice/HomeNotices";
import { WelcomeOnboarding } from "@/src/components/onboarding/WelcomOnboarding";
import { ShuffleButton, TabBar, TopBlurView, useTabBarHeight } from "@/src/components/ui";
import { WeeklyGoalCard } from "@/src/features/goal/components/WeeklyGoalCard";
import { WeeklyGoalSheet } from "@/src/features/goal/components/WeeklyGoalSheet";
import { useWeeklyDistance } from "@/src/features/goal/hooks/useWeeklyDistance";
import { useWeeklyGoal } from "@/src/store/weeklyGoal";
import { useCourseSheet } from "@/src/store/courseSheet";
import { floatingGap } from "@/src/design-system/tokens/floating";
import { mapHeaderHeight } from "@/src/design-system/tokens/layout";
import { darkTheme } from "@/src/design-system/themes/dark";
import { core } from "@/src/design-system/tokens/colors";
import { useSplashUntilLocationReady } from "@/src/features/permission/useSplashUntilLocationReady";
import { BottomSheetModal } from "@gorhom/bottom-sheet";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useRef, useState } from "react";
import { Confetti, ConfettiMethods } from "react-native-fast-confetti";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function Home() {
    const [showListView, setShowListView] = useState(false);

    const confettiRef = useRef<ConfettiMethods | null>(null);
    const { height: windowHeight, width: windowWidth } = useWindowDimensions();

    const mapBottomSheetRef = useRef<BottomSheetModal>(null);

    const [showOnboarding, setShowOnboarding] = useState(false);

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

    return (
        <View style={styles.container}>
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
                    <WeeklyGoalCard
                        distanceKm={weekly.isLoading ? null : weekly.distanceKm}
                        targetKm={targetKm}
                        daysLeft={weekly.daysLeft}
                        onPress={() => goalSheetRef.current?.present()}
                    />
                    <HomeNotices />
                    {refreshable && <ShuffleButton onPress={onShuffle} />}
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
            {!courseSheetOpen && <TabBar />}

            <WeeklyGoalSheet
                sheetRef={goalSheetRef}
                bottomInset={tabBarHeight + floatingGap}
            />

            <Confetti
                ref={confettiRef}
                fallDuration={4000}
                count={100}
                // 색종이는 장식 그래픽이라 면·글자 토큰을 쓰지 않는다.
                // 강조색만 토큰에서 가져와 Primary 가 바뀌면 함께 따라간다.
                colors={["#D9D9D9", darkTheme.primary, core.white]}
                flakeSize={{ width: 12, height: 8 }}
                fadeOutOnEnd={true}
                cannonsPositions={[
                    { x: windowWidth / 2, y: windowHeight - 200 },
                    { x: windowWidth / 2, y: windowHeight - 200 },
                ]}
                blastDuration={800}
                autoplay={false}
            />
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
});

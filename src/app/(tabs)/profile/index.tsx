import { AlertIcon } from "@/assets/svgs/svgs";
import { deleteUser, invalidateToken } from "@/src/apis";
import { UserCourseInfo } from "@/src/apis/types/course";
import { CourseSection } from "@/src/components/profile/CourseSection";
import { Info } from "@/src/components/profile/Info";
import {
    BottomModal,
    ButtonWithMap,
    Header,
    ScrollButton,
    useScrollTopButton,
    useTabBarHeight,
    TabBar,
    Typography,
    showToast,
} from "@/src/components/ui";
import { Tabs, TabOption } from "@/src/design-system/molecules/Tabs";
import { darkTheme } from "@/src/design-system/themes/dark";
import { spacing } from "@/src/design-system/tokens/spacing";
import { useAuthStore } from "@/src/store/authState";
import { BottomSheetModal } from "@gorhom/bottom-sheet";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { Alert, SafeAreaView, StyleSheet, View, type ScrollViewInstance } from "react-native";
import { ScrollView } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const PROFILE_TABS: TabOption<"info" | "course">[] = [
    { key: "info", title: "내 정보" },
    { key: "course", title: "내 코스" },
];

export default function ProfileScreen() {
    const { tab } = useLocalSearchParams();
    const [selectedTab, setSelectedTab] = useState<"info" | "course">(
        tab === "course" ? "course" : "info",
    );
    const [modalType, setModalType] = useState<"logout" | "withdraw">("logout");
    const bottomSheetRef = useRef<BottomSheetModal>(null);
    const router = useRouter();
    const { logout } = useAuthStore();
    const [selectedCourse, setSelectedCourse] = useState<UserCourseInfo | null>(
        null,
    );
    const [isDeleteMode, setIsDeleteMode] = useState(false);
    const scrollViewRef = useRef<ScrollViewInstance>(null);
    const scrollTop = useScrollTopButton();
    const { bottom } = useSafeAreaInsets();
    const tabBarHeight = useTabBarHeight();

    const onPressSignButton = useCallback(
        async (modalType: "logout" | "withdraw") => {
            bottomSheetRef.current?.close();
            if (modalType === "logout") {
                await invalidateToken();
                showToast("success", "로그아웃 되었습니다.", bottom + 60);
                logout();
            } else {
                Alert.alert("회원 탈퇴", "정말로 탈퇴하시겠습니까?", [
                    {
                        text: "취소",
                        style: "cancel",
                    },
                    {
                        text: "탈퇴",
                        onPress: async () => {
                            await deleteUser();
                            showToast(
                                "success",
                                "회원 탈퇴 되었습니다.",
                                bottom + 60,
                            );
                            logout();
                        },
                    },
                ]);
            }
        },
        [bottomSheetRef, logout, bottom],
    );
    return (
        <View style={styles.container}>
            {/* 탭 바만큼 자리를 비우지 않는다.
                비워 두면 유리 뒤에 아무것도 없어 알약이 그냥 어두운 띠로 보인다.
                내용은 알약 밑으로 흘러가고, 끝까지 읽을 수 있도록
                스크롤하는 쪽이 제 아래 여백으로 그만큼을 더 갖는다. */}
            <SafeAreaView style={styles.safeAreaView}>
                {/* Header */}
                <View>
                    <Header
                        titleText={isDeleteMode ? "코스 삭제" : "마이페이지"}
                        hasBackButton={isDeleteMode}
                        onBack={() => setIsDeleteMode(false)}
                        onDelete={
                            selectedTab === "course" && !isDeleteMode
                                ? () => setIsDeleteMode(true)
                                : undefined
                        }
                    />
                    {!isDeleteMode && (
                        <Tabs
                            options={PROFILE_TABS}
                            selected={selectedTab}
                            onSelect={setSelectedTab}
                        />
                    )}
                </View>
                {/* Content */}
                {selectedTab === "info" && (
                    <Info
                        setModalType={setModalType}
                        modalRef={bottomSheetRef}
                        scrollViewRef={scrollViewRef}
                        onScroll={scrollTop.onScroll}
                        scrollEventThrottle={scrollTop.scrollEventThrottle}
                    />
                )}
                {selectedTab === "course" && (
                    <CourseSection
                        selectedCourse={selectedCourse}
                        setSelectedCourse={setSelectedCourse}
                        isDeleteMode={isDeleteMode}
                        setIsDeleteMode={setIsDeleteMode}
                    />
                )}
            </SafeAreaView>
            <BottomModal
                bottomSheetRef={bottomSheetRef}
                canClose={true}
                handleStyle={styles.handle}
            >
                <View style={styles.modalContainer}>
                    <View style={styles.modalContent}>
                        <AlertIcon color={darkTheme.secondary} />
                        <View style={styles.modalText}>
                            <Typography variant="headline" color="white">
                                {modalType === "logout"
                                    ? "로그아웃 하시겠습니까?"
                                    : "회원 탈퇴하시겠습니까?"}
                            </Typography>
                            <Typography variant="body3" color="gray40">
                                {modalType === "logout"
                                    ? "간편 로그인을 통해 다시 로그인할 수 있습니다"
                                    : "활동 내역 및 저장된 정보는 삭제되며 복구할 수 없습니다"}
                            </Typography>
                        </View>
                    </View>
                    <ButtonWithMap
                        iconType="home"
                        onPress={() => onPressSignButton(modalType)}
                        onPressIcon={() => {
                            router.replace("/");
                        }}
                        title={
                            modalType === "logout" ? "로그아웃" : "회원 탈퇴"
                        }
                    />
                </View>
            </BottomModal>

            {selectedTab === "info" && (
                <ScrollButton
                    visible={scrollTop.visible}
                    onPress={() => {
                        scrollViewRef.current?.scrollTo({
                            y: 0,
                            animated: true,
                        });
                    }}
                />
            )}

            {/* {selectedTab === "course" && selectedCourse && (
                <SlideToAction
                    label="이 코스로 러닝 시작"
                    onSlideSuccess={() => {
                        router.push(`/run/${selectedCourse.id}/-1`);
                    }}
                    color="green"
                    direction="left"
                />
            )} */}
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: darkTheme.uiBackground,
    },
    safeAreaView: {
        flex: 1,
        backgroundColor: darkTheme.uiBackground,
    },
    handle: {
        paddingTop: spacing[12],
        paddingBottom: spacing[32],
    },
    modalContainer: {
        gap: spacing[32],
        // 시트가 떠 있는 카드가 되어 아래 가장자리가 보인다.
        // 주 행동이 그 선에 닿지 않도록 카드가 제 여백을 갖는다.
        paddingBottom: spacing[28],
    },
    modalContent: {
        gap: spacing[16],
        alignItems: "center",
        marginBottom: spacing[32],
    },
    modalText: {
        gap: spacing[4],
        alignItems: "center",
    },
});

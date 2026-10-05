import { DefaultLogo } from "@/assets/icons/icons";
import { ChevronIcon } from "@/assets/svgs/svgs";
import { CourseResponse } from "@/src/apis/types/course";
import { errorLog } from "@/src/utils/devLog";
import { getDistance } from "@/src/utils/mapUtils";
import { BottomSheetModal } from "@gorhom/bottom-sheet";
import * as Location from "expo-location";
import { useEffect, useRef, useState } from "react";
import { FlatList, Image, Pressable, StyleSheet, View } from "react-native";
import { BottomModal, DualFilter, EmptyListView, FilterButton, FilterRow, GhostLabel, Section, TAB_BAR_HEIGHT_FLAT, Typography, UserCount } from "@/src/components/ui";
import { Control } from "@/src/design-system/atoms/Control";
import { radius } from "@/src/design-system/tokens/radius";
import { screenGutter, sectionGap, sectionPadding } from "@/src/design-system/tokens/layout";
import { darkTheme } from "@/src/design-system/themes/dark";
import { spacing } from "@/src/design-system/tokens/spacing";
import { Divider } from "@/src/design-system/atoms/Divider";

interface CourseListViewProps {
    courses: CourseResponse[];
    selectedCourse: CourseResponse | null;
    onShowCourseInfo: (course: CourseResponse) => void;
    maxHeight: number;
    /** 정렬 시트가 열리고 닫힘을 알린다. 이 목록을 담은 시트가 자리를 비켜 준다. */
    onSortSheetChange?: (open: boolean) => void;
}

const CourseListView = ({
    courses,
    selectedCourse,
    onShowCourseInfo,
    maxHeight,
    onSortSheetChange,
}: CourseListViewProps) => {
    const [filter, setFilter] = useState<"near" | "trend">("near");
    const [sortedCourses, setSortedCourses] = useState<CourseResponse[]>([]);

    useEffect(() => {
        const sortCourses = async () => {
            if (filter === "near") {
                try {
                    const { status } =
                        await Location.requestForegroundPermissionsAsync();
                    if (status !== "granted") {
                        errorLog("Permission to access location was denied");
                        // 권한이 없으면 인기순으로 대체하거나 사용자에게 알림
                        setSortedCourses(
                            [...courses].sort(
                                (a, b) => b.runnersCount - a.runnersCount
                            )
                        );
                        return;
                    }

                    const userLocation =
                        await Location.getCurrentPositionAsync();
                    const newSorted = [...courses].sort((a, b) => {
                        const distanceA = getDistance(
                            {
                                lat: userLocation.coords.latitude,
                                lng: userLocation.coords.longitude,
                            },
                            { lat: a.startLat, lng: a.startLng }
                        );
                        const distanceB = getDistance(
                            {
                                lat: userLocation.coords.latitude,
                                lng: userLocation.coords.longitude,
                            },
                            { lat: b.startLat, lng: b.startLng }
                        );
                        return distanceA - distanceB;
                    });
                    setSortedCourses(newSorted);
                } catch (error) {
                    errorLog("Failed to get location or sort courses:", error);
                    // 에러 발생 시 기본 정렬 또는 다른 처리
                    setSortedCourses(courses);
                }
            } else {
                // filter === "trend"
                const newSorted = [...courses].sort(
                    (a, b) => b.runnersCount - a.runnersCount
                );
                setSortedCourses(newSorted);
            }
        };

        sortCourses();
    }, [filter, courses]);

    // 정렬 고르기는 따로 떠오르는 시트로 연다.
    //
    // 예전에는 목록 자리에 정렬 선택을 그려 넣어, 코스 목록이 통째로
    // 사라지고 그 자리에 선택지가 나타났다. 무엇을 고르는 중인지,
    // 뒤에 무엇이 있었는지가 사라져 돌아갈 길이 보이지 않았다.
    // 기록·내 코스 화면은 이미 BottomModal 로 띄우고 있다.
    const sortSheetRef = useRef<BottomSheetModal>(null);

    /**
     * 두 시트는 한 번의 전환이므로 같은 프레임에 출발해야 한다.
     *
     * 알림을 시트의 onChange·onDismiss 에만 걸어 두면, 그 신호는 열림과 닫힘이
     * 끝난 뒤에야 온다. 그래서 정렬 시트가 다 올라온 다음에 뒤의 목록 시트가
     * 뒤늦게 내려가 한 박자 어긋나 보였다.
     * 여는 순간·닫는 순간에 여기서 먼저 알리고, onChange 와 onDismiss 는
     * 손으로 쓸어 내려 닫은 경우를 받는 자리로만 남긴다.
     * 같은 값이 두 번 와도 받는 쪽에서 걸러진다.
     */
    const onPressFilter = () => {
        onSortSheetChange?.(true);
        sortSheetRef.current?.present();
    };

    const onPressNear = () => {
        setFilter("near");
        onSortSheetChange?.(false);
        sortSheetRef.current?.dismiss();
    };

    const onPressTrend = () => {
        setFilter("trend");
        onSortSheetChange?.(false);
        sortSheetRef.current?.dismiss();
    };

    return (
        <View style={{ maxHeight: maxHeight }}>
            {/* 정렬은 카드 밖, 배경 위에 바로 놓이는 1뎁스 필터 버튼이다.
                카드 안에 두면 카드와 면이 같아 버튼이 사라지고,
                면을 올리면 목록보다 정렬이 더 눈에 띈다.
                제목은 시트가 가지므로 카드는 내용만 담는다.

                줄은 다른 화면의 필터 줄과 같은 FilterRow 를 쓴다. */}
            <FilterRow style={styles.filterRow}>
                <FilterButton
                    onPress={onPressFilter}
                    title={filter === "near" ? "가까운 순" : "인기 순"}
                />
            </FilterRow>
            <Section containerStyle={styles.listCard}>
                <FlatList
                    style={{
                        maxHeight: maxHeight - sectionPadding,
                    }}
                    // 줄 사이 간격은 목록이 갖는다. 항목이 제 아래 여백으로
                    // 가지면 마지막 줄만 따로 0 으로 깎아야 하고,
                    // 섹션이 주는 간격과 겹쳐 두 배가 되는 자리가 생긴다.
                    contentContainerStyle={{ gap: sectionPadding }}
                    data={sortedCourses}
                    ListEmptyComponent={
                        <EmptyListView
                            description={`등록된 코스 정보가 존재하지 않습니다.\n러닝을 통해 코스를 등록해 주세요.`}
                        />
                    }
                    renderItem={({ item }) => (
                        <CourseGalleryItem
                            showLogo={item.myGhostInfo ? true : false}
                            courseName={item.name}
                            distance={item.distance / 1000}
                            elevation={item.elevationGain}
                            userCount={item.runnersCount}
                            imageUrl={item.thumbnailUrl}
                            isSelected={selectedCourse?.id === item.id}
                            onClickCourse={() => onShowCourseInfo(item)}
                        />
                    )}
                    showsVerticalScrollIndicator={false}
                />
            </Section>
            {/* 지도 탭의 탭 바는 둥근 윗면이 없는 변형이라 FLAT 을 쓴다 */}
            <BottomModal
                bottomSheetRef={sortSheetRef}
                bottomInset={TAB_BAR_HEIGHT_FLAT}
                onChange={(index) => onSortSheetChange?.(index >= 0)}
                onDismiss={() => onSortSheetChange?.(false)}
            >
                <DualFilter
                    description="정렬 방식"
                    firstLabel="가까운 순"
                    secondLabel="인기 순"
                    onPressFirst={onPressNear}
                    onPressSecond={onPressTrend}
                    selected={filter === "near" ? "first" : "second"}
                    style={{ marginBottom: spacing[28] }}
                />
            </BottomModal>
        </View>
    );
};

export const CourseGalleryItem = ({
    courseName,
    distance,
    elevation,
    userCount,
    imageUrl,
    isSelected,
    onClickCourse,
    showLogo = false,
    isDeleteMode = false,
    isChecked = false,
    onCheck,
}: {
    courseName: string;
    distance: number;
    elevation: number;
    userCount: number;
    isSelected: boolean;
    imageUrl: string;
    onClickCourse?: () => void;
    showLogo?: boolean;
    isDeleteMode?: boolean;
    isChecked?: boolean;
    onCheck?: () => void;
}) => {
    return (
        <Pressable style={styles.galleryItem} onPress={onClickCourse}>
            {/* 코스 이미지 */}
            <View style={styles.imageContainer}>
                {showLogo && <GhostLabel style={styles.ghostLabel} />}
                <Image
                    source={imageUrl ? { uri: imageUrl } : DefaultLogo}
                    style={styles.image}
                />
            </View>
            {/* 코스 정보 */}
            <View style={styles.contentContainer}>
                {/* 코스 이름 */}
                <View style={styles.contentHeader}>
                    <Typography
                        variant="subhead1"
                        color={isSelected ? "white" : "gray20"}
                    >
                        {courseName}
                    </Typography>
                    {isDeleteMode && onCheck ? (
                        <Control
                            type="checkFill"
                            status={isChecked}
                            onChange={onCheck}
                        />
                    ) : (
                        <ChevronIcon color={darkTheme.ui07} />
                    )}
                </View>
                {/* 코스 거리, 고도 */}
                <View>
                    {/* 코스 거리 */}
                    <View style={styles.distanceContainer}>
                        <Typography variant="body1" color="gray40">
                            거리
                        </Typography>
                        <Divider />
                        <Typography variant="body1" color="gray40">
                            {distance.toFixed(2)}
                            km
                        </Typography>
                    </View>
                    {/* 코스 고도 */}
                    <View style={styles.elevationContainer}>
                        <Typography variant="body1" color="gray40">
                            고도
                        </Typography>
                        <Divider />
                        <Typography variant="body1" color="gray40">
                            {elevation}m
                        </Typography>
                    </View>
                </View>
                {/* 유저 수 */}
                <UserCount userCount={userCount} />
            </View>
        </Pressable>
    );
};

const styles = StyleSheet.create({
    // 줄과 목록 사이는 "내 코스" 탭과 같은 sectionGap 이다.
    filterRow: {
        marginBottom: sectionGap,
    },
    // 가장자리 여백은 필터 줄이 제 패딩으로 갖고 있으므로
    // 카드도 같은 값을 직접 갖는다. 바깥에서 한 번에 주면
    // 필터 줄에 여백이 두 번 들어가 칩만 안쪽으로 밀린다.
    listCard: {
        marginHorizontal: screenGutter,
    },
    galleryItem: {
        flexDirection: "row",
        gap: sectionPadding,
        // 그림과 글자 덩어리의 가운데를 맞춘다.
        // 글자가 네 줄이라 그림(120)보다 높아, 위를 맞추면 그림 아래만 빈다.
        alignItems: "center",
    },
    imageContainer: {
        backgroundColor: darkTheme.ui03,
        width: 120,
        height: 120,
        borderRadius: radius.base,
        alignItems: "center",
        justifyContent: "center",
        position: "relative",
    },
    image: {
        width: 120,
        height: 120,
        borderRadius: radius.base,
    },
    contentContainer: {
        gap: spacing[4],
        flex: 1,
    },
    contentHeader: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
    },
    distanceContainer: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing[8],
    },
    elevationContainer: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing[8],
    },
    ghostLabel: {
        position: "absolute",
        top: spacing[4],
        left: spacing[4],
        zIndex: 1,
    },
});

export default CourseListView;

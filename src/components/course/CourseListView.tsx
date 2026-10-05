import { DefaultLogo } from "@/assets/icons/icons";
import { ChevronIcon } from "@/assets/svgs/svgs";
import { CourseResponse } from "@/src/apis/types/course";
import { errorLog } from "@/src/utils/devLog";
import { getDistance } from "@/src/utils/mapUtils";
import { BottomSheetModal } from "@gorhom/bottom-sheet";
import * as Location from "expo-location";
import { useEffect, useRef, useState } from "react";
import { FlatList, Image, Pressable, StyleSheet, View } from "react-native";
import { BottomModal, DualFilter, EmptyListView, FilterButton, FilterRow, GhostLabel, Section, useTabBarHeight, Typography, UserCount } from "@/src/components/ui";
import { Control } from "@/src/design-system/atoms/Control";
import { radius } from "@/src/design-system/tokens/radius";
import { screenGutter, sectionGap, sectionPadding } from "@/src/design-system/tokens/layout";
import { darkTheme } from "@/src/design-system/themes/dark";
import { spacing } from "@/src/design-system/tokens/spacing";
import { floatingGap } from "@/src/design-system/tokens/floating";
import { Divider } from "@/src/design-system/atoms/Divider";
import { Tabs } from "@/src/design-system/molecules/Tabs";
import { useAuthStore } from "@/src/store/authState";

interface CourseListViewProps {
    courses: CourseResponse[];
    selectedCourse: CourseResponse | null;
    onShowCourseInfo: (course: CourseResponse) => void;
    /** 정렬 시트가 열리고 닫힘을 알린다. 이 목록을 담은 시트가 자리를 비켜 준다. */
    onSortSheetChange?: (open: boolean) => void;
}

const CourseListView = ({
    courses,
    selectedCourse,
    onShowCourseInfo,
    onSortSheetChange,
}: CourseListViewProps) => {
    const tabBarHeight = useTabBarHeight();
    const { uuid } = useAuthStore();
    /**
     * 카드 안의 갈래.
     *
     * 아래 탭 바가 화면을 옮긴다면 이 줄은 같은 카드 안에서 무엇을 볼지를 고른다.
     * 내가 만든 코스와 주변 코스는 수가 크게 다르고 찾는 목적도 달라,
     * 한 목록에 섞어 두면 내 것을 찾기 위해 남의 것을 지나쳐야 한다.
     */
    const [scope, setScope] = useState<"mine" | "near">("mine");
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

    const shownCourses =
        scope === "mine"
            ? sortedCourses.filter((c) => c.ownerUuid === uuid)
            : sortedCourses;

    return (
        /* 카드가 탭 바 위에서 끝난다.
           시트 자체는 화면 바닥까지 내려가 탭 바 유리 뒤로 면이 이어지지만,
           **내용**까지 그 밑으로 들어가면 탭 바가 코스 줄 한가운데를 가로질러
           카드를 자른다. 가려지는 높이만큼 아래를 비워 비켜 세운다.

           이 몫을 시트 바깥(`bottomInset`)에 두지 않는 까닭은, 바깥에 두면
           시트 면도 함께 올라와 탭 바 뒤가 비기 때문이다. 면은 바닥까지
           내려가고 내용만 비킨다. */
        <View style={[styles.sheetBody, { paddingBottom: tabBarHeight }]}>
            {/* 갈래를 고르는 줄. 카드의 머리 노릇을 하므로 밑줄로만 나타낸다. */}
            <View style={styles.scopeTabs}>
                <Tabs
                    options={[
                        { key: "mine", title: "내 코스" },
                        { key: "near", title: "내 주변 코스" },
                    ]}
                    selected={scope}
                    onSelect={setScope}
                />
            </View>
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
            <Section containerStyle={styles.listCard} style={styles.listFill}>
                <FlatList
                    style={styles.listFill}
                    // 줄 사이 간격은 목록이 갖는다. 항목이 제 아래 여백으로
                    // 가지면 마지막 줄만 따로 0 으로 깎아야 하고,
                    // 섹션이 주는 간격과 겹쳐 두 배가 되는 자리가 생긴다.
                    contentContainerStyle={{ gap: sectionPadding }}
                    data={shownCourses}
                    ListEmptyComponent={
                        <EmptyListView
                            description={
                                scope === "mine"
                                    ? `아직 등록한 코스가 없어요.\n러닝을 마치면 코스로 남길 수 있어요.`
                                    : `주변에 등록된 코스가 없어요.\n러닝을 통해 첫 코스를 남겨 보세요.`
                            }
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
            <BottomModal
                bottomSheetRef={sortSheetRef}
                bottomInset={tabBarHeight + floatingGap}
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
                        style={styles.contentTitle}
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
    /**
     * 시트가 주는 자리를 그대로 채운다.
     *
     * 예전에는 창 높이에서 500 을 뺀 값을 받아 썼다. 시트의 높이와 아무
     * 상관이 없는 수라, 시트보다 긴 내용이 아래로 넘쳐 탭 바 밑으로 들어갔다.
     * 자리는 시트가 정하고 목록은 그 안에서 스크롤한다.
     *
     * 아래 여백은 두지 않는다. 시트 자체가 탭 바 위에서 끝나므로
     * 가려질 일이 없고, 내용이 길면 시트의 둥근 바닥에서 잘린다.
     */
    sheetBody: {
        flex: 1,
    },

    // 갈래 줄은 카드 밖, 시트의 머리 자리에 놓인다
    scopeTabs: {
        marginHorizontal: screenGutter,
        marginBottom: sectionGap,
    },
    filterRow: {
        marginBottom: sectionGap,
    },
    // 가장자리 여백은 필터 줄이 제 패딩으로 갖고 있으므로
    // 카드도 같은 값을 직접 갖는다. 바깥에서 한 번에 주면
    // 필터 줄에 여백이 두 번 들어가 칩만 안쪽으로 밀린다.
    /**
     * 카드가 남는 자리에 맞춰 줄어든다.
     *
     * 시트는 제 높이를 내주지만, 그 안의 카드와 목록이 줄어들 줄 모르면
     * 내용 길이만큼 늘어나 시트 밖으로 넘친다. 넘친 자리는 탭 바 뒤라
     * 코스 줄 한가운데가 가로질려 잘린 것처럼 보였다.
     * 바깥에서 안으로 `flex: 1` 을 이어 줘야 자리가 전해진다.
     */
    /**
     * 카드가 제 내용만큼만 선다.
     *
     * `flex: 1` 이던 때는 코스가 한 줄뿐이어도 카드가 시트 바닥까지 늘어나,
     * 줄 하나 아래로 빈 면이 길게 남았다. 카드는 담은 것의 테두리이므로
     * 담은 것이 적으면 작아야 한다.
     *
     * 대신 `flexShrink` 를 둔다. 늘지는 않되, 목록이 시트보다 길면 남는
     * 자리까지만 쓰고 그 안에서 스크롤한다. 줄이지 않으면 긴 목록이
     * 시트 밖으로 넘쳐 다시 탭 바 밑으로 들어간다.
     */
    listCard: {
        marginHorizontal: screenGutter,
        flexShrink: 1,
    },
    listFill: {
        flexShrink: 1,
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
        gap: spacing[8],
    },
    /**
     * 이름이 자리를 양보한다.
     *
     * 예전에는 줄지 않아, 이름이 길면 제가 쓸 만큼 늘어나 화살표를
     * 줄 밖으로 밀어냈다. 폭이 넉넉할 때는 드러나지 않다가
     * 시트가 떠 있는 카드가 되어 32 좁아지자 화살표가 사라졌다.
     *
     * 화살표는 "눌러서 들어간다"는 뜻이라 어떤 폭에서도 남아야 한다.
     * 줄어드는 쪽은 이름이다.
     */
    contentTitle: {
        flex: 1,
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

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
import { core } from "@/src/design-system/tokens/colors";
import { LinearGradient } from "expo-linear-gradient";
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
            {/* 코스 카드가 시트 면에 바로 놓인다.
                예전에는 회색 카드가 목록을 감싸고 그 안에 코스 카드가 또
                들어 있었다. 코스 카드가 글자 몇 줄짜리 줄이던 때는 그 틀이
                줄들을 한 묶음으로 보이게 했지만, 카드가 제 그림을 갖게 되면서
                카드 안에 카드가 되어 어느 것이 고를 대상인지 흐려졌다.
                틀을 걷으면 좌우로 40 이 돌아와 그림도 그만큼 커진다. */}
            <FlatList
                    style={styles.listFill}
                    // 줄 사이 간격은 목록이 갖는다. 항목이 제 아래 여백으로
                    // 가지면 마지막 줄만 따로 0 으로 깎아야 하고,
                    // 섹션이 주는 간격과 겹쳐 두 배가 되는 자리가 생긴다.
                    contentContainerStyle={styles.listContent}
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

/**
 * 코스 한 장.
 *
 * 썸네일이 카드를 꽉 채우고 글자가 그 위에 얹힌다. 예전에는 120 짜리
 * 그림이 왼쪽에 있고 오른쪽에 글자가 섰는데, 코스를 고르는 일은 생김새를
 * 보고 고르는 일이라 그림이 작으면 고를 수가 없었다. 120 안에서는 어떤
 * 코스는 네모고 어떤 코스는 길쭉하다는 것 말고는 읽히는 것이 없다.
 *
 * 그림을 키우면 글자를 놓을 자리가 없어진다. 그래서 글자를 그림 위로
 * 올리고, 글자가 앉는 아래쪽에만 어둠을 깔아 읽히게 한다.
 */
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
            <Image
                source={imageUrl ? { uri: imageUrl } : DefaultLogo}
                style={StyleSheet.absoluteFill}
                resizeMode="cover"
            />

            {/* 글자가 앉는 아래쪽에만 어둠을 깐다.
                카드 전체를 고르게 어둡게 하면 그림을 키운 뜻이 사라지고,
                어둠이 없으면 밝은 지도 위에서 흰 글자가 사라진다.
                위쪽 45% 는 건드리지 않아 코스의 모양이 그대로 보인다. */}
            <LinearGradient
                colors={["rgba(0,0,0,0)", "rgba(0,0,0,0.55)", "rgba(0,0,0,0.85)"]}
                locations={[0.45, 0.75, 1]}
                style={StyleSheet.absoluteFill}
                pointerEvents="none"
            />

            {/* 고른 코스는 테두리로 나타낸다.
                글자 색으로만 나타내던 때는 그림이 커지면서 글자가 카드의
                한구석이 되어, 어느 것을 골랐는지 한눈에 들어오지 않았다. */}
            {isSelected && (
                <View style={styles.selectedRing} pointerEvents="none" />
            )}

            {/* 위쪽 줄. 왼쪽은 고스티 보유 표시, 오른쪽은 지금 할 수 있는 일. */}
            <View style={styles.topRow}>
                {showLogo ? <GhostLabel /> : <View />}
                {isDeleteMode && onCheck ? (
                    <Control type="checkFill" status={isChecked} onChange={onCheck} />
                ) : (
                    <ChevronIcon color={core.white} />
                )}
            </View>

            {/* 아래쪽 글자. 이름이 가장 크고 그 아래로 잰 값이 한 줄에 선다. */}
            <View style={styles.caption}>
                <Typography
                    variant="subhead1"
                    color="white"
                    numberOfLines={2}
                    style={styles.captionTitle}
                >
                    {courseName}
                </Typography>
                <View style={styles.captionMeta}>
                    <Typography variant="body3" color="gray20">
                        {distance.toFixed(2)}km
                    </Typography>
                    <Divider />
                    <Typography variant="body3" color="gray20">
                        고도 {elevation}m
                    </Typography>
                    <Divider />
                    <UserCount userCount={userCount} />
                </View>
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
     * 목록이 남는 자리에 맞춰 줄어든다.
     *
     * 늘지는 않되, 코스가 시트보다 많으면 남는 자리까지만 쓰고 그 안에서
     * 스크롤한다. 줄이지 않으면 긴 목록이 시트 밖으로 넘쳐 탭 바 밑으로
     * 들어간다.
     */
    listFill: {
        flexShrink: 1,
    },
    listContent: {
        gap: sectionPadding,
        marginHorizontal: screenGutter,
    },
    /**
     * 카드 한 장.
     *
     * 16:10 이다. 정사각에 가까우면 가로로 긴 코스가 좌우로 남고,
     * 더 납작하면 둥근 코스가 위아래로 잘린다. 지도에서 흔한 코스 모양이
     * 가로로 조금 긴 쪽이라 거기에 맞춘다.
     */
    galleryItem: {
        width: "100%",
        aspectRatio: 16 / 10,
        borderRadius: radius.base,
        overflow: "hidden",
        backgroundColor: darkTheme.ui03,
        justifyContent: "space-between",
    },
    /**
     * 고른 코스의 테두리.
     *
     * 안쪽에 그린다. 바깥에 두면 카드가 2 커져 목록의 줄이 그 줄만
     * 어긋나고, 안쪽이면 그림의 가장자리를 1 가릴 뿐이다.
     */
    selectedRing: {
        ...StyleSheet.absoluteFillObject,
        borderRadius: radius.base,
        borderWidth: 2,
        borderColor: darkTheme.primary,
    },
    topRow: {
        flexDirection: "row",
        alignItems: "flex-start",
        justifyContent: "space-between",
        padding: spacing[12],
    },
    caption: {
        padding: spacing[16],
        gap: spacing[4],
    },
    // 이름이 길면 두 줄까지 간다. 세 줄이면 그림이 글자에 묻힌다.
    captionTitle: {
        // 그림 위의 글자는 제 그림자를 가져야 밝은 자리에서도 읽힌다
        textShadowColor: "rgba(0, 0, 0, 0.5)",
        textShadowOffset: { width: 0, height: 1 },
        textShadowRadius: 3,
    },
    captionMeta: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing[8],
    },
});

export default CourseListView;

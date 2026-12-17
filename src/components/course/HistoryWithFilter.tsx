import { RunResponse } from "@/src/apis/types/run";
import WatchSyncBanner from "@/src/features/workoutSync/components/WatchSyncBanner";
import { useUnSyncedWatchWorkoutCount } from "@/src/features/workoutSync/hooks/useUnSyncedWatchWorkoutCount";
import { formatDate } from "@/src/utils/formatDate";
import { getDate } from "@/src/utils/runUtils";
import { BottomSheetModal } from "@gorhom/bottom-sheet";
import { FlashList } from "@shopify/flash-list";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { GoRunCalendar } from "../calendar/GoRunCalendar";
import { BottomModal, DualFilter, EmptyListView, FilterBar, ScrollButton, Section, Typography, useTabBarHeight, useScrollTopButton } from "@/src/components/ui";
import { RunHistoryItem } from "./RunHistoryItem";
import { RunHistoryGalleryItem } from "./RunHistoryGalleryItem";
import { screenGutter, sectionGap } from "@/src/design-system/tokens/layout";
import { spacing } from "@/src/design-system/tokens/spacing";

type HistoryWithFilterProps = {
    data: RunResponse[];
    onClickItem: (history: RunResponse) => void;
    hasNextPage: boolean;
    fetchNextPage: () => void;
    isFetchingNextPage?: boolean;
};

type FilteredData = {
    type: "date" | "course";
    data: DataGroup[];
};

type DataGroup = {
    label: string;
    data: RunResponse[];
};

export const HistoryWithFilter = ({
    data,
    onClickItem,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
    searchPeriod,
    setSearchPeriod,
    selectedFilter,
    setSelectedFilter,
}: HistoryWithFilterProps & {
    searchPeriod: { startDate: Date; endDate: Date };
    setSearchPeriod: (period: { startDate: Date; endDate: Date }) => void;
    selectedFilter: "date" | "course";
    setSelectedFilter: (type: "date" | "course") => void;
}) => {
    const tabBarHeight = useTabBarHeight();
    const [selectedView, setSelectedView] = useState<"list" | "gallery">(
        "list"
    );
    const [displayData, setDisplayData] = useState<FilteredData>({
        type: "date",
        data: [],
    });
    const [bottomSheetType, setBottomSheetType] = useState<
        "date" | "filter" | "view"
    >("date");
    const bottomSheetRef = useRef<BottomSheetModal>(null);
    const scrollTop = useScrollTopButton();
    const scrollViewRef = useRef<any>(null);

    const dateGroups: FilteredData = useMemo(() => {
        const groups = new Map<string, RunResponse[]>();

        data.forEach((item) => {
            const date = formatDate(new Date(item.startedAt));
            if (!groups.has(date)) {
                groups.set(date, []);
            }
            groups.get(date)?.push(item);
        });

        const dateData = Array.from(groups.entries()).map(([label, data]) => ({
            label,
            data,
        }));

        return { type: "date", data: dateData };
    }, [data]);

    const courseGroups: FilteredData = useMemo(() => {
        const groups = new Map<string, RunResponse[]>();

        data.forEach((item) => {
            const course = item.courseInfo?.name ?? null;
            if (!course) {
                if (!groups.has("")) {
                    groups.set("", []);
                }
                groups.get("")!.push(item);
                return;
            }
            if (!groups.has(course)) {
                groups.set(course, [item]);
            } else {
                groups.get(course)?.push(item);
            }
        });

        const courseData = Array.from(groups.entries())
            .map(([label, data]) => ({
                label,
                data,
            }))
            .sort((a, b) => {
                if (a.label === "") {
                    return 1;
                }
                if (b.label === "") {
                    return -1;
                }
                return 0;
            });

        return { type: "course", data: courseData };
    }, [data]);

    useEffect(() => {
        if (selectedFilter === "date") {
            setDisplayData(dateGroups);
        } else {
            setDisplayData(courseGroups);
        }
    }, [selectedFilter, dateGroups, courseGroups]);

    const onPressFilterItem = (type: "date" | "filter" | "view") => {
        setBottomSheetType(type);
        bottomSheetRef.current?.present();
    };

    const onPressFilterType = (type: "date" | "course") => {
        setSelectedFilter(type);
        bottomSheetRef.current?.close();
    };

    const onPressViewType = (type: "list" | "gallery") => {
        setSelectedView(type);
        bottomSheetRef.current?.close();
    };

    const { count, isLoading: isLoadingWatchSync } =
        useUnSyncedWatchWorkoutCount();
    const router = useRouter();
    return (
        <View style={{ flex: 1, gap: sectionGap }}>
            <FilterBar
                searchPeriod={searchPeriod}
                setSearchPeriod={setSearchPeriod}
                onClickFilter={onPressFilterItem}
                selectedFilter={selectedFilter}
                selectedView={selectedView}
            />
            {isLoadingWatchSync ? (
                <></>
            ) : (
                <View style={{ marginHorizontal: 16.5 }}>
                    <WatchSyncBanner count={count} />
                </View>
            )}
            <FlashList
                ref={scrollViewRef}
                onScroll={scrollTop.onScroll}
                scrollEventThrottle={scrollTop.scrollEventThrottle}
                data={displayData.data}
                /* 목록은 알약 밑으로 흘러가고, 마지막 줄까지 읽을 수 있도록
                   스크롤하는 쪽이 제 아래 여백으로 그만큼을 더 갖는다.
                   바깥 여백으로 비우면 알약 뒤에 화면 바닥색이 띠로 깔린다.
                   까닭은 `useTabBarHeight` 에 적어 두었다.
                   탭 바를 비켜 가는 값이라 간격 스케일 대상이 아니다. */
                style={{ paddingHorizontal: screenGutter }}
                contentContainerStyle={{ paddingBottom: tabBarHeight }}
                ListEmptyComponent={
                    <Section>
                        <EmptyListView
                            description={`기록이 없다고요? 괜찮아요\n당신의 첫 러닝은 바로 오늘이 될 수 있어요`}
                        />
                    </Section>
                }
                /* 날짜 묶음은 카드가 아니다.
                   한때 `Section` 으로 감싸 날짜와 기록들을 한 면에 담았다.
                   그러면 카드 안에 카드가 들어가 테두리가 두 겹이 되고,
                   정작 눌러야 할 것은 안쪽 카드인데 바깥 면이 먼저 눈에
                   걸린다. 날짜는 묶음의 **이름**일 뿐이므로 글자만 둔다. */
                renderItem={({ item, index }) => (
                    <View
                        key={item.label + index}
                        style={[
                            styles.dateGroup,
                            displayData.data.length - 1 !== index
                                ? { marginBottom: spacing[32] }
                                : null,
                        ]}
                    >
                        <Typography variant="sectionhead" color="white">
                            {item.label}
                        </Typography>
                        <View style={styles.dateItems}>
                            {item.data.map((history) =>
                            selectedView === "list" ? (
                                <RunHistoryItem
                                    key={history.runningId}
                                    mode={
                                        history.ghostRunningId
                                            ? "GHOST"
                                            : "SOLO"
                                    }
                                    name={history.name}
                                    courseName={
                                        selectedFilter === "date"
                                            ? history.courseInfo?.name ?? null
                                            : getDate(history.startedAt)
                                    }
                                    startedAt={history.startedAt}
                                    imageUrl={history.screenShotUrl ?? null}
                                    distance={history.recordInfo.distance}
                                    duration={history.recordInfo.duration}
                                    averagePace={history.recordInfo.averagePace}
                                    onShowHistory={() => {
                                        router.push(
                                            `/stats/result/${
                                                history.runningId
                                            }/${history.courseInfo?.id ?? -1}/${
                                                history.ghostRunningId ?? -1
                                            }`
                                        );
                                    }}
                                    isSelected={false}
                                />
                            ) : (
                                <RunHistoryGalleryItem
                                    key={history.runningId}
                                    mode={
                                        history.ghostRunningId
                                            ? "GHOST"
                                            : "SOLO"
                                    }
                                    imageUrl={history.screenShotUrl ?? ""}
                                    name={history.name}
                                    courseName={
                                        history.courseInfo?.name ?? null
                                    }
                                    distance={history.recordInfo.distance}
                                    duration={history.recordInfo.duration}
                                    averagePace={history.recordInfo.averagePace}
                                    cadence={history.recordInfo.cadence}
                                    onShowHistory={() => {
                                        router.push(
                                            `/stats/result/${
                                                history.runningId
                                            }/${history.courseInfo?.id ?? -1}/${
                                                history.ghostRunningId ?? -1
                                            }`
                                        );
                                    }}
                                    isSelected={false}
                                    startedAt={history.startedAt}
                                    selectedFilter={selectedFilter}
                                />
                                )
                            )}
                        </View>
                    </View>
                )}
                showsVerticalScrollIndicator={false}
                extraData={selectedFilter}
                onEndReached={
                    hasNextPage
                        ? () => {
                              if (!isFetchingNextPage) {
                                  fetchNextPage();
                              }
                          }
                        : undefined
                }
                onEndReachedThreshold={0.5}
            />
            <ScrollButton
                visible={scrollTop.visible}
                onPress={() => {
                    scrollViewRef.current?.scrollTo({
                        y: 0,
                        animated: true,
                    });
                }}
            />
            <BottomModal bottomSheetRef={bottomSheetRef}>
                {bottomSheetType === "date" && (
                    <GoRunCalendar
                        period={searchPeriod}
                        setPeriod={setSearchPeriod}
                    />
                )}
                {bottomSheetType === "filter" && (
                    <DualFilter
                        description="정렬 방식"
                        firstLabel="날짜별"
                        secondLabel="코스별"
                        onPressFirst={() => {
                            onPressFilterType("date");
                        }}
                        onPressSecond={() => {
                            onPressFilterType("course");
                        }}
                        selected={
                            selectedFilter === "date" ? "first" : "second"
                        }
                        style={{ marginBottom: spacing[28] }}
                    />
                )}
                {bottomSheetType === "view" && (
                    <DualFilter
                        description="보기 방식"
                        firstLabel="목록"
                        secondLabel="앨범"
                        onPressFirst={() => onPressViewType("list")}
                        onPressSecond={() => onPressViewType("gallery")}
                        selected={selectedView === "list" ? "first" : "second"}
                        style={{ marginBottom: spacing[28] }}
                    />
                )}
            </BottomModal>
        </View>
    );
};

const styles = StyleSheet.create({
    /**
     * 날짜 하나와 그날의 기록들.
     *
     * 면도 테두리도 없다. 날짜는 묶음의 이름일 뿐이고, 눌리는 것은
     * 안쪽 기록 카드다. 묶음에 면을 주면 카드 안에 카드가 들어가
     * 테두리가 두 겹이 된다.
     *
     * 이름과 첫 카드 사이는 12 다. 카드끼리의 20 보다 좁아야 그 날짜가
     * 아래 카드들의 이름이라는 것이 보인다. 같은 값으로 두면 날짜가
     * 카드들과 나란한 한 줄로 읽힌다.
     */
    dateGroup: {
        gap: spacing[12],
    },
    /** 같은 날의 기록끼리 */
    dateItems: {
        gap: spacing[20],
    },
});

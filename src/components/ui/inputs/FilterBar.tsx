import { CalendarIcon, ShowIcon } from "@/assets/svgs/svgs";
import { Button } from "@/src/design-system/atoms/Button";
import { spacing } from "@/src/design-system/tokens/spacing";
import { formatDate } from "@/src/utils/formatDate";
import { StyleProp, StyleSheet, View, ViewStyle } from "react-native";
import { ButtonWithIcon, FilterButton } from "../buttons/FilterButton";

interface FilterBarProps {
    searchPeriod: {
        startDate: Date;
        endDate: Date;
    };
    setSearchPeriod: (period: { startDate: Date; endDate: Date }) => void;
    onClickFilter: (type: "date" | "filter" | "view") => void;
    selectedFilter: "date" | "course";
    selectedView: "list" | "gallery";
    filters?: {
        date?: boolean;
        filter?: boolean;
        view?: boolean;
    };
    isDeleteMode?: boolean;
    setIsDeleteMode?: (isDeleteMode: boolean) => void;
    selectedCount?: number;
    onDelete?: () => void;
    isLoading?: boolean;
}

/**
 * 필터 칩이 서는 줄.
 *
 * 화면마다 거르는 조건은 달라도 줄의 생김새는 같아야 한다.
 * 예전에는 FilterBar 만 이 모양을 갖고 있어서, 칩 하나만 필요한 곳은
 * 저마다 View 를 만들어 간격과 가장자리 여백이 조금씩 달라졌다.
 * 줄을 따로 빼 FilterBar 도 이것을 쓴다.
 */
/**
 * 기록과 코스를 처음 열 때의 시작일.
 *
 * 기본은 최근 30일이었는데, 그보다 오래된 기록은 기간을 직접 고쳐야만
 * 보였다. 처음에는 전부 보여 주고 좁히는 쪽을 사용자에게 맡긴다.
 * 이 날짜와 같거나 이른 시작일은 "전체 기간" 으로 표시한다.
 */
export const ALL_TIME_START = new Date(2000, 0, 1);

export const FilterRow = ({
    children,
    style,
}: {
    children: React.ReactNode;
    style?: StyleProp<ViewStyle>;
}) => <View style={[styles.filterBar, style]}>{children}</View>;

export const FilterBar = ({
    searchPeriod,
    setSearchPeriod,
    onClickFilter,
    selectedFilter,
    selectedView,
    filters = {
        date: true,
        filter: true,
        view: true,
    },
    isDeleteMode = false,
    setIsDeleteMode = () => {},
    selectedCount = 0,
    onDelete,
    isLoading = false,
}: FilterBarProps) => {
    const hasSelection = selectedCount > 0;
    const canDelete = hasSelection && !isLoading;
    const { date, filter, view } = filters;
    return (
        <FilterRow>
            {date && (
                <ButtonWithIcon
                    icon={<CalendarIcon />}
                    // 25.06.21 형식으로 되도록
                    title={
                        searchPeriod.startDate <= ALL_TIME_START
                            ? "전체 기간"
                            : `${formatDate(searchPeriod.startDate)} ~${formatDate(
                        searchPeriod.endDate,
                    )}`
                    }
                    onPress={() => onClickFilter("date")}
                />
            )}
            {view && (
                <ButtonWithIcon
                    icon={<ShowIcon />}
                    title={selectedView === "list" ? "목록" : "앨범"}
                    onPress={() => onClickFilter("view")}
                />
            )}
            {filter && (
                <FilterButton
                    onPress={() => onClickFilter("filter")}
                    title={selectedFilter === "date" ? "날짜별" : "코스별"}
                />
            )}
            {isDeleteMode && (
                /* 고른 코스를 지우는 행동이라 되돌릴 수 없다.
                   secondary 로 두어 다른 필터와 성격이 다름을 드러낸다.

                   크기는 medium 이다. 필터 칩과 같은 48 이라야 한 줄로 읽힌다.
                   small(40)로 두면 줄에서 가장 중요한 행동이 가장 작아 보인다. */
                <Button
                    title="삭제하기"
                    onPress={onDelete ?? (() => {})}
                    disabled={!canDelete}
                    size="medium"
                    theme="secondary"
                    style={styles.deleteButton}
                />
            )}
        </FilterRow>
    );
};

const styles = StyleSheet.create({
    filterBar: {
        flexDirection: "row",
        justifyContent: "flex-start",
        alignItems: "center",
        gap: spacing[6],
        paddingHorizontal: spacing[16],
    },
    deleteButton: {
        marginLeft: "auto",
    },
});

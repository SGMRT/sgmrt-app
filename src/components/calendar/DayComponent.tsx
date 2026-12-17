import { StyleSheet, TouchableOpacity, View } from "react-native";
import { Typography } from "@/src/components/ui";
import { ghostLime } from "@/src/design-system/tokens/colors";
import { radius } from "@/src/design-system/tokens/radius";
import { darkTheme } from "@/src/design-system/themes/dark";
import { spacing } from "@/src/design-system/tokens/spacing";

export const DayComponent = (day: any) => {
    //boolean
    const isStartingDay = !!day.marking?.startingDay;
    const isEndingDay = !!day.marking?.endingDay;
    const isInPeriod = !!day.marking?.selected;

    const isSoloPeriod = isStartingDay && isEndingDay;
    const isSelected = isStartingDay || isEndingDay || isInPeriod;

    const isRun = !!day.marking?.run;

    return (
        <TouchableOpacity
            onPress={() => day.onPress(day.date)}
            onLongPress={() => day.onLongPress(day.date)}
            style={[
                styles.DayContainer,
                isSelected && styles.DaySelected,
                isStartingDay && styles.DayStarting,
                isEndingDay && styles.DayEnding,
                isSoloPeriod && styles.DaySoloPeriod,
            ]}
        >
            <Typography
                variant="subhead1"
                color={isSelected ? "white" : "gray40"}
            >
                {day.date.day}
            </Typography>
            <View
                style={[
                    styles.Dot,
                    isRun && { backgroundColor: darkTheme.ui07 },
                ]}
            />
        </TouchableOpacity>
    );
};

const styles = StyleSheet.create({
    DayContainer: {
        // 위아래가 같아야 날짜가 띠 한가운데에 앉는다.
        // 예전에는 위 4 아래 8 에 점까지 흐름에 들어 있어
        // 날짜가 띠 가운데보다 6 높았다.
        paddingVertical: spacing[6],
        width: 40,
        alignItems: "center",
        justifyContent: "center",
        marginVertical: -5,
        marginHorizontal: 0,
    },
    // 고른 기간을 덮는 띠.
    //
    // Primary 를 어둡게 깐 자리다. 100(#4D5700)은 카드보다 밝기가 0.228 높아
    // 면 사다리의 어떤 단계보다도 크게 떠올랐다. 가장 밝은 카드 위 면(ui02)이
    // 0.136 인데 그보다 훨씬 위였다. 띠는 바탕이지 내용이 아닌데 내용보다
    // 앞섰고, 그 밝기의 황록색은 카키로 읽힌다. 채도가 낮아서가 아니라
    // 그 밝기에서 낼 수 있는 채도의 96%를 이미 쓰고 있었다.
    //
    // 110 으로 내리면 카드와의 차이가 0.119 로 ui02 바로 아래에 앉아
    // 면 사다리 안으로 들어오고, 흰 날짜와의 대비도 7.84 에서 12.34 로 오른다.
    DaySelected: { backgroundColor: ghostLime[110], width: "101%" },
    DayStarting: {
        borderTopLeftRadius: radius.md,
        borderBottomLeftRadius: radius.md,
    },
    DayEnding: { borderTopRightRadius: radius.md, borderBottomRightRadius: radius.md },
    DaySoloPeriod: { borderRadius: radius.md, width: 40 },
    // 달린 날을 알리는 표시.
    //
    // 흐름에서 빼 둔다. 흐름에 있으면 날짜를 제 높이만큼 위로 밀어
    // 띠 가운데에서 벗어나게 한다.
    Dot: {
        position: "absolute",
        bottom: 4,
        width: 2,
        height: 2,
        borderRadius: radius.full,
    },
});

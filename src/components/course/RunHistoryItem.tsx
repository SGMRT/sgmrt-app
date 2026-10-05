import { GhostIcon, ChevronIcon } from "@/assets/svgs/svgs";
import { getFormattedPace, getRunTime } from "@/src/utils/runUtils";
import { StyleSheet, TouchableOpacity, View } from "react-native";
import { Typography } from "@/src/components/ui";
import { radius } from "@/src/design-system/tokens/radius";
import { darkTheme } from "@/src/design-system/themes/dark";
import { spacing } from "@/src/design-system/tokens/spacing";
import { Divider } from "@/src/design-system/atoms/Divider";

export interface RunHistoryItemProps {
    mode: "SOLO" | "GHOST";
    name: string;
    courseName: string | null;
    distance: number;
    duration: number;
    averagePace: number;
    cadence: number;
    onShowHistory: () => void;
    isSelected: boolean;
}

export const RunHistoryItem = ({
    mode,
    name,
    courseName,
    distance,
    duration,
    averagePace,
    cadence,
    onShowHistory,
    isSelected,
}: RunHistoryItemProps) => {
    return (
        <TouchableOpacity style={styles.itemContainer} onPress={onShowHistory}>
            <View style={styles.body}>
                <View style={styles.nameContainer}>
                    {mode === "GHOST" && (
                        <View style={styles.iconCompactContainer}>
                            <GhostIcon
                                width={13}
                                height={8.13}
                                color={darkTheme.primary}
                            />
                        </View>
                    )}
                    {/* 줄에서 가장 먼저 읽혀야 하는 것이다.
                        subhead1(18)은 바로 아래 수치(body2, 16)와 2 밖에
                        차이가 나지 않아, 이름과 수치가 같은 무게로 읽혔다.
                        한 단계 올려 어느 러닝인지가 먼저 들어오게 한다. */}
                    <Typography
                        variant="headline"
                        color={isSelected ? "white" : "gray20"}
                        numberOfLines={1}
                    >
                        {name}
                    </Typography>
                    {courseName && (
                        <>
                            <Divider />
                            <Typography
                                variant="caption1"
                                color={isSelected ? "gray20" : "gray40"}
                                numberOfLines={1}
                                style={styles.courseName}
                            >
                                {courseName}
                            </Typography>
                        </>
                    )}
                </View>
                <View style={styles.content}>
                    {[
                        `${distance.toFixed(2)}km`,
                        getRunTime(duration, "HH:MM:SS_IF_HH_EXISTS"),
                        getFormattedPace(averagePace),
                        `${cadence}spm`,
                    ].map((text) => (
                        <View key={text} style={styles.stat}>
                            <Typography
                                variant="body2"
                                color={isSelected ? "gray20" : "gray40"}
                                numberOfLines={1}
                            >
                                {text}
                            </Typography>
                        </View>
                    ))}
                </View>
            </View>
            <ChevronIcon
                color={isSelected ? darkTheme.ui09 : darkTheme.ui07}
                width={18}
                height={18}
            />
        </TouchableOpacity>
    );
};

const styles = StyleSheet.create({
    itemContainer: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing[8],
    },
    // 꺾쇠는 줄 오른쪽 끝에 두고 나머지가 남은 폭을 다 쓴다.
    // 예전에는 꺾쇠가 코스명 바로 뒤에 붙어 줄 가운데쯤에 떠 있었다.
    // 그러면 "이 코스를 연다" 로 읽히는데 실제로 열리는 것은 이 기록이다.
    body: {
        flex: 1,
        gap: 2,
    },
    nameContainer: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
    },
    iconCompactContainer: {
        width: 22,
        height: 22,
        borderRadius: radius.sm,
        backgroundColor: "rgba(226, 255, 0, 0.2)",
        justifyContent: "center",
        alignItems: "center",
    },
    content: {
        flexDirection: "row",
        alignItems: "center",
    },
    // 수치를 같은 폭의 칸에 담아 목록을 세로로 훑을 때 줄이 맞게 한다.
    //
    // 예전에는 왼쪽에 몰려 있고 오른쪽 3분의 1 이 비어 있었다.
    // 값 사이의 구분선은 뺐다. 칸이 갈라 주므로 선이 값에서 떨어져
    // 칸 경계에 뜨기만 한다.
    stat: {
        flex: 1,
    },
    // 제목과 꺾쇠 사이에 끼어 있었다. 꺾쇠가 오른쪽으로 가면서 생긴 자리를
    // 다 쓰되, 제목이 길면 코스명이 먼저 줄어들게 한다.
    courseName: {
        flexShrink: 1,
    },
});

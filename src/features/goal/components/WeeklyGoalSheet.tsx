import { RedoIcon } from "@/assets/svgs/svgs";
import { BottomModal, Section, Typography } from "@/src/components/ui";
import { darkTheme } from "@/src/design-system/themes/dark";
import { GoalRuler } from "./GoalRuler";
import { Button } from "@/src/design-system/atoms/Button";
import { radius } from "@/src/design-system/tokens/radius";
import { spacing } from "@/src/design-system/tokens/spacing";
import {
    WEEKLY_GOAL_DEFAULT_KM,
    WEEKLY_GOAL_MAX_KM,
    WEEKLY_GOAL_MIN_KM,
    useWeeklyGoal,
} from "@/src/store/weeklyGoal";
import { BottomSheetModal } from "@gorhom/bottom-sheet";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

interface WeeklyGoalSheetProps {
    sheetRef: React.RefObject<BottomSheetModal | null>;
    bottomInset: number;
}

/**
 * 이번 주 목표를 고치는 시트.
 *
 * 설정 화면 안에 두지 않고 카드에서 바로 연다. 목표를 바꾸고 싶어지는 때는
 * 카드를 보고 "이건 너무 많다/적다" 고 느낀 순간이고, 그때 설정을 찾아
 * 들어가라고 하면 대부분 그냥 지나간다.
 */
export function WeeklyGoalSheet({ sheetRef, bottomInset }: WeeklyGoalSheetProps) {
    const { targetKm, setTargetKm, clearTarget } = useWeeklyGoal();

    /**
     * 시트 안에서만 쓰는 값.
     *
     * 누를 때마다 바로 저장하면 뒤의 카드가 손가락 아래에서 따라 움직여,
     * 고르는 중인지 정해진 것인지 알 수 없다. 확인을 눌러야 나간다.
     */
    const [draft, setDraft] = useState(targetKm ?? WEEKLY_GOAL_DEFAULT_KM);

    // 열 때마다 지금 값에서 시작한다. 지난번에 만지다 만 숫자가 남아 있으면
    // 카드가 말하는 것과 시트가 말하는 것이 달라진다.
    useEffect(() => {
        setDraft(targetKm ?? WEEKLY_GOAL_DEFAULT_KM);
    }, [targetKm]);

    const confirm = () => {
        setTargetKm(draft);
        sheetRef.current?.dismiss();
    };

    const remove = () => {
        clearTarget();
        sheetRef.current?.dismiss();
    };

    return (
        <BottomModal bottomSheetRef={sheetRef} bottomInset={bottomInset}>
            {/* 제목은 다른 시트와 같은 부품으로 세운다.
                공유 방식 시트가 `Section` 에 subhead1·가운데 맞춤으로
                서 있고, 정렬 시트도 같은 크기에 가운데 맞춤이다.
                여기만 sectionhead(20) 왼쪽 맞춤에 여백을 손으로 적고 있어,
                손잡이에서 제목까지의 사이가 다른 시트와 달랐다.
                부품을 같이 쓰면 그 사이는 다시 잴 일이 없다. */}
            <Section
                title="이번 주 목표"
                titleColor="white"
                titleVariant="subhead1"
                centerTitle
                containerStyle={styles.sheet}
                style={styles.body}
            >
                {/* 조절 줄과 그것을 풀어 주는 한 줄은 한 덩어리다.
                    설명이 제목 바로 아래에 있을 때는 제목과 설명 사이를
                    `Section` 의 구분선이 갈라, 설명이 제목이 아니라
                    조작에 딸린 것으로 읽혔다. 게다가 이 문장이 말하는 것은
                    제목이 아니라 **저장한 뒤에 일어나는 일**이다.
                    그 일이 일어나는 버튼 바로 위가 제자리다. */}
                <View style={styles.control}>
                    {/* 지금 고른 값. 눈금자 위에 크게 둔다.
                        끄는 동안 손가락이 눈금을 가리므로, 값은 손가락이
                        닿지 않는 자리에서 따로 읽혀야 한다. */}
                    {/* 이 시트에서 고르는 것은 이 숫자 하나다.
                        26 이던 때는 바로 아래 눈금자와 비슷한 무게여서,
                        무엇을 고르는 중인지가 한눈에 들어오지 않았다.
                        러닝 결과의 거리와 같은 크기(60)로 세운다. */}
                    <View style={styles.value}>
                        <Typography variant="hero" color="white">
                            {draft}
                        </Typography>
                        <Typography variant="subhead1" color="gray50">
                            km
                        </Typography>
                    </View>

                    <GoalRuler
                        value={draft}
                        onChange={setDraft}
                        min={WEEKLY_GOAL_MIN_KM}
                        max={WEEKLY_GOAL_MAX_KM}
                    />

                    <Typography
                        variant="body3"
                        color="gray50"
                        style={styles.note}
                    >
                        목표를 세우고 어제의 나를 넘어서 보세요
                    </Typography>
                </View>

                {/* 끝내는 두 길을 한 줄에 둔다.
                    되돌리기가 저장 아래에 글자로만 있을 때는, 주된 행동을
                    지나친 뒤에야 나오는 꼬리처럼 보였고 시트도 그만큼 길어졌다.

                    같은 줄에 서되 크기가 다르다. 되돌리기는 그림 한 칸만
                    차지하고 저장이 남는 자리를 다 쓴다. 둘이 반씩 나눠 가지면
                    무게가 같아져, 되돌리는 일과 정하는 일이 맞먹어 보인다.
                    높이는 둘 다 56 이다. 한쪽을 낮추면 줄의 밑선이 어긋난다. */}
                <View style={styles.actions}>
                    {/* 글자 없이 그림만 남긴다.
                        되돌리는 일은 이 줄에서 보조이므로, 글자까지 가지면
                        `목표 저장` 과 폭을 두고 겨룬다. 그림은 지도 위
                        `코스 셔플` 과 같은 것이다. 둘 다 "지금 것을 버리고
                        처음으로 되돌린다" 를 뜻하므로, 같은 뜻에는 같은
                        그림이 서야 한다. */}
                    {targetKm !== null && (
                        <Pressable
                            onPress={remove}
                            style={styles.reset}
                            accessibilityRole="button"
                            accessibilityLabel="목표 초기화"
                        >
                            <RedoIcon color={darkTheme.ui09} />
                        </Pressable>
                    )}
                    <Button
                        title="목표 저장"
                        onPress={confirm}
                        size="large"
                        theme="primary"
                        style={styles.confirm}
                    />
                </View>
            </Section>
        </BottomModal>
    );
}

const styles = StyleSheet.create({
    /**
     * 시트 안에서는 `Section` 이 카드가 아니라 틀이다.
     *
     * 면을 지운다. 시트가 이미 제 면으로 바깥과 갈려 있어 그 위에 또
     * 카드를 얹으면 층이 둘이 되고, 어느 것이 시트인지 흐려진다.
     * 가져다 쓰는 것은 면이 아니라 **여백과 제목 자리**다.
     *
     * 제목 덩어리와 내용 사이는 12 다. 기본값 24 는 카드 안에 여러 덩어리가
     * 놓일 때의 값이고, 여기는 제목 바로 아래에 그 제목을 풀어 주는
     * 한 줄이 붙는 자리라 그만큼 떨어지면 둘이 남남으로 보인다.
     */
    sheet: {
        backgroundColor: "transparent",
        /**
         * 시트가 바닥에 두는 여유.
         *
         * `Section` 의 기본값 20 은 카드가 다른 카드와 나란히 설 때의
         * 값이다. 시트의 마지막 줄 아래는 바로 화면 끝이라, 같은 값으로는
         * 버튼이 모서리에 닿아 보인다. 28 은 코스 상세 시트와 정렬 시트가
         * 이미 바닥에 두고 있는 값이다.
         *
         * 제목 덩어리와 내용 사이는 `Section` 의 기본값(24)을 그대로 쓴다.
         * 한때 12 로 좁혔던 것은 제목 바로 아래에 설명문이 붙어 있었기
         * 때문인데, 그 문장이 조절 줄 아래로 내려가면서 좁힐 까닭이 없어졌다.
         */
        paddingBottom: spacing[28],
    },
    /**
     * 덩어리 사이.
     *
     * 시트 안에는 덩어리가 둘이다. 목표를 고르는 자리와, 고른 것을
     * 저장하거나 지우는 자리다. 둘 사이를 24 로 벌리고 덩어리 안쪽은
     * 8 로 붙여, 간격만 보고도 어디까지가 한 묶음인지 알 수 있게 한다.
     * 전부 20 으로 고르게 두었을 때는 다섯 줄이 모두 남남으로 보였다.
     */
    body: {
        gap: spacing[24],
    },
    control: {
        gap: spacing[8],
    },
    // 값과 단위는 밑선에서 만난다. 가운데를 맞추면 작은 쪽이 떠 보인다.
    value: {
        flexDirection: "row",
        alignItems: "baseline",
        justifyContent: "center",
        gap: spacing[6],
    },
    // 조절 줄이 가운데 맞춤이므로 그것을 풀어 주는 줄도 같이 선다
    note: {
        textAlign: "center",
    },
    /**
     * 지금 값을 보여 줄 뿐 누를 수 없다.
     *
     * 면을 깔지 않는다. 한때 시트보다 어두운 면을 깔아 파여 들어간 칸으로
     * 보이게 하려 했는데, 시트 자체가 이미 `uiBackground` 라 더 내려갈
     * 칸이 없어 면이 아예 보이지 않았다. 한 단계 올리면 이번에는 좌우
     * 조절 버튼과 같은 색이 되어 읽을 것과 누를 것이 붙는다.
     *
     * 그 둘을 가르는 것은 밝기가 아니라 **면이 있느냐**다. 누를 것에만
     * 면이 있고 읽을 것은 그냥 글자로 선다.
     */
    actions: {
        flexDirection: "row",
        gap: spacing[8],
    },
    /**
     * 그림만 있는 보조 버튼.
     *
     * 높이는 옆의 `목표 저장`(large, 56)과 같다. 한쪽을 낮추면 줄의 밑선이
     * 어긋난다. 폭은 정사각으로 두어 그림이 한가운데에 선다.
     */
    reset: {
        width: 56,
        height: 56,
        borderRadius: radius.base,
        backgroundColor: darkTheme.ui01,
        alignItems: "center",
        justifyContent: "center",
    },
    // 지우기가 가져가고 남는 자리를 다 쓴다.
    // 목표가 없을 때는 지우기가 없으므로 줄을 혼자 채운다.
    confirm: {
        flex: 1,
    },
});

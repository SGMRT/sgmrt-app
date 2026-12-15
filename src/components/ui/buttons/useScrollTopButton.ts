import { useCallback, useRef, useState } from "react";
import type { NativeScrollEvent, NativeSyntheticEvent } from "react-native";

/**
 * 맨 위로 보내는 버튼이 나타나기 시작하는 거리.
 *
 * 화면 높이의 4분의 1쯤이다. 이보다 짧게 잡으면 손가락이 살짝 미끄러진
 * 정도에도 버튼이 떴다 사라져 깜빡이고, 길게 잡으면 한참 내려간 뒤에야
 * 나타나 정작 필요할 때 없다.
 */
const SHOW_AT = 240;

/**
 * 버튼이 사라지는 거리.
 *
 * 나타나는 거리와 같게 두면 그 지점에서 손을 멈췄을 때
 * 1px 움직임에도 버튼이 떴다 꺼졌다 한다. 사라지는 쪽을 낮게 잡아
 * 한 번 뜬 버튼이 쉽게 꺼지지 않게 한다.
 */
const HIDE_AT = 160;

/**
 * 스크롤을 내렸을 때만 "맨 위로" 버튼을 보여 주기 위한 상태.
 *
 * 버튼은 늘 떠 있을 이유가 없다. 화면 맨 위에서는 할 일이 없는데도
 * 내용 위에 얹혀 자리를 가린다.
 */
export function useScrollTopButton() {
    const [visible, setVisible] = useState(false);
    const visibleRef = useRef(false);

    const onScroll = useCallback(
        (e: NativeSyntheticEvent<NativeScrollEvent>) => {
            const y = e.nativeEvent.contentOffset.y;
            const next = visibleRef.current ? y > HIDE_AT : y > SHOW_AT;
            if (next === visibleRef.current) return;
            visibleRef.current = next;
            setVisible(next);
        },
        []
    );

    return { visible, onScroll, scrollEventThrottle: 16 };
}

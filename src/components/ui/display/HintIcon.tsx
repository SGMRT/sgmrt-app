import { InfoIcon } from "@/assets/svgs/svgs";
import { darkTheme } from "@/src/design-system/themes/dark";

/**
 * 더 설명할 것이 있다고 알리는 기호.
 *
 * 글자 옆에 붙어 "눌러 보면 더 있다" 만 말하고 물러나는 자리다.
 * 그려진 캔버스가 13x14 라 크기를 적지 않으면 옆 글자(16)보다 작게 서고,
 * 호출부가 저마다 색을 골라 넘기면 화면마다 밝기가 달라진다.
 * 실제로 네 곳 중 한 곳만 ui03·16 이었고 나머지 셋은 ui07·13 이었다.
 *
 * 크기와 색을 여기서 한 번만 정한다. 부르는 쪽은 자리만 잡는다.
 */
const SIZE = { width: 16, height: 17 } as const;

export const HintIcon = () => (
    <InfoIcon color={darkTheme.ui03} width={SIZE.width} height={SIZE.height} />
);

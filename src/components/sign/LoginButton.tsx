import { Button, ButtonTheme } from "@/src/design-system/atoms/Button";

interface LoginButtonProps {
    text: string;
    /**
     * 어느 제휴사의 버튼인지.
     *
     * 예전에는 부르는 쪽이 면 색과 글자색을 직접 넘겼는데,
     * 로그인 화면에서 쓰는 색은 제휴사가 정해 둔 값이라 고를 여지가 없다.
     * 이름으로 받아 색은 디자인 시스템이 정한다.
     */
    provider: "kakao" | "apple";
    icon: React.ReactNode;
    disabled?: boolean;
    onPress: () => void;
}

/**
 * 제휴사별 버튼 면.
 *
 * 애플은 ui03 이다. 예전에는 ui02 였는데, 그 값은 주 행동 버튼의 비활성 면과
 * 같아서 누를 수 있을 때와 없을 때가 구분되지 않았다.
 * 한 단계 올리면 비활성(ui02)보다 밝아 "지금 누를 수 있다" 가 드러나고,
 * 검은 화면에서 카카오 노란 면 아래 놓이는 자리에도 맞는다.
 */
const THEME: Record<LoginButtonProps["provider"], ButtonTheme> = {
    kakao: "kakao",
    apple: "ui03",
};

const LoginButton = ({
    text,
    provider,
    icon,
    disabled,
    onPress,
}: LoginButtonProps) => {
    return (
        <Button
            title={text}
            theme={THEME[provider]}
            size="large"
            leading={icon}
            onPress={onPress}
            disabled={disabled}
            block
        />
    );
};

export default LoginButton;

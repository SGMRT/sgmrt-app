import { type KeyboardTypeOptions, StyleSheet, TextInput, View } from "react-native";
import { Typography } from "./Typography";
import { darkTheme } from "@/src/design-system/themes/dark";
import { spacing } from "@/src/design-system/tokens/spacing";

interface InfoItemProps {
    title: string;
    required?: boolean;
    placeholder?: string;
    value?: string | null;
    keyboardType?: KeyboardTypeOptions;
    maxLength?: number;
    unit?: string;
    onChangeText?: (text: string) => void;
}

export default function InfoItem({
    title,
    required = false,
    placeholder = "",
    value,
    keyboardType,
    maxLength,
    unit,
    onChangeText,
}: InfoItemProps) {
    return (
        <View>
            <InfoFieldTitle title={title} required={required} />
            <InfoField
                placeholder={placeholder}
                value={value}
                keyboardType={keyboardType}
                maxLength={maxLength}
                unit={unit}
                onChangeText={onChangeText}
            />
        </View>
    );
}

interface InfoFieldTitleProps {
    title: string;
    required?: boolean;
}

interface InfoFieldProps {
    placeholder?: string;
    unit?: string;
    keyboardType?: KeyboardTypeOptions;
    maxLength?: number;
    value?: string | null;
    onChangeText?: (text: string) => void;
}

export const InfoFieldTitle = ({ title, required }: InfoFieldTitleProps) => {
    return (
        <View
            style={{
                flexDirection: "row",
            }}
        >
            <Typography variant="subhead2" color="white">
                {title}
            </Typography>
            {required && (
                <Typography variant="subhead2" color="red">
                    *
                </Typography>
            )}
        </View>
    );
};

const InfoField = ({
    placeholder,
    value,
    keyboardType,
    maxLength,
    unit,
    onChangeText,
}: InfoFieldProps) => {
    return (
        <View style={styles.infoField}>
            <TextInput
                style={styles.infoFieldInput}
                placeholderTextColor={darkTheme.ui04}
                placeholder={placeholder}
                keyboardType={keyboardType}
                maxLength={maxLength ?? undefined}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="off"
                value={value ?? undefined}
                onChangeText={onChangeText}
            />
            {unit && (
                <Typography variant="body2" color="gray60">
                    {unit}
                </Typography>
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    infoFieldInput: {
        color: darkTheme.ui09,
        fontSize: 16,
        fontFamily: "SpoqaHanSansNeo-Regular",
        flex: 1,
    },
    infoField: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingTop: 6,
        paddingBottom: spacing[8],
        borderBottomWidth: 1,
        borderBottomColor: darkTheme.ui01,
    },
});

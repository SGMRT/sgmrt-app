import { Typography } from "@/src/components/ui";
import { useLocationInfoStore } from "@/src/store/locationInfo";
import { StyleSheet, View } from "react-native";
import { useLocationInfoUpdater } from "./useLocationInfoUpdater";
import { displayTemperature } from "./weatherInfoPolicy";

export default function WeatherInfo() {
    useLocationInfoUpdater();
    const { address, temperature, weatherLastUpdated } = useLocationInfoStore();
    const shown = displayTemperature(
        temperature,
        weatherLastUpdated ? new Date(weatherLastUpdated).getTime() : null,
        Date.now()
    );

    return (
        <View style={styles.weatherInfoContainer}>
            <Typography variant="subhead2" color="gray40">
                {address}
                {shown != null ? ` ${Math.round(shown)}°` : " --°"}
            </Typography>
        </View>
    );
}

const styles = StyleSheet.create({
    weatherInfoContainer: {
        height: 50,
        justifyContent: "center",
        alignItems: "center",
    },
});

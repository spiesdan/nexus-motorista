import React from 'react';
import { SafeAreaView, Text } from 'react-native';

const SetupWarningScreen = ({ error }: { error?: Error }) => {
    return (
        <SafeAreaView style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
            <Text>{error?.message || 'Service unavailable'}</Text>
        </SafeAreaView>
    );
};

export default SetupWarningScreen;

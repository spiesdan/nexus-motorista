import BootScreen from '../../screens/BootScreen';
import LocationPermissionScreen from '../../screens/LocationPermissionScreen';

export const Boot = {
    screen: BootScreen,
    options: {
        headerShown: false,
        gestureEnabled: false,
        animation: 'none',
    },
};

export const LocationPermission = {
    screen: LocationPermissionScreen,
    options: {
        headerShown: false,
        gestureEnabled: false,
        animation: 'none',
    },
};

const CoreStack = {
    Boot,
    LocationPermission,
};

export default CoreStack;

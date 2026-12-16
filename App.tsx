import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DatabaseProvider } from './src/data/DatabaseProvider';
import { HomeScreen } from './src/screens/HomeScreen';

export default function App() {
  return (
    <SafeAreaProvider>
      <DatabaseProvider>
        <HomeScreen />
      </DatabaseProvider>
      <StatusBar style="dark" />
    </SafeAreaProvider>
  );
}

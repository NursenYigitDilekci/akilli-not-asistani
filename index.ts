// Uygulama girişi: expo-router ve (yalnız Android derlemesinde) ana ekran widget'ı (BL-02).
import 'expo-router/entry';

import { registerAndroidWidget } from './src/widget/registerWidget';

registerAndroidWidget();

import type { WidgetTaskHandlerProps } from 'react-native-android-widget';

import { QUICK_NOTE_WIDGET_NAME, QuickNoteWidget } from './QuickNoteWidget';

/** Widget eklenince, güncellenince veya boyutu değişince çizer; tıklamalar bağlantıyla açılır. */
export async function widgetTaskHandler(props: WidgetTaskHandlerProps): Promise<void> {
  if (props.widgetInfo.widgetName !== QUICK_NOTE_WIDGET_NAME) {
    return;
  }
  switch (props.widgetAction) {
    case 'WIDGET_ADDED':
    case 'WIDGET_UPDATE':
    case 'WIDGET_RESIZED':
      props.renderWidget({
        light: <QuickNoteWidget />,
        dark: <QuickNoteWidget dark />,
      });
      break;
    default:
      break;
  }
}

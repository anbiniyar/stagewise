export interface ClaudeCodeConfig {
  port?: number;
  name?: string;
  description?: string;
}

export interface SelectedElement {
  nodeType: string;
  xpath: string;
  attributes: Record<string, string | boolean | number>;
  textContent: string;
  ownProperties: Record<string, unknown>;
  boundingClientRect: {
    top: number;
    left: number;
    height: number;
    width: number;
  };
  pluginInfo: Array<{ pluginName: string; content: string }>;
  parent?: SelectedElement;
}

export interface UserMessageMetadata {
  currentUrl: string | null;
  currentTitle: string | null;
  currentZoomLevel: number;
  viewportResolution: { width: number; height: number };
  devicePixelRatio: number;
  userAgent: string;
  locale: string;
  selectedElements: SelectedElement[];
}

export interface UserMessageContentItem {
  type: 'text' | 'image';
  text?: string;
  mimeType?: string;
  data?: string;
}

export interface UserMessage {
  id: string;
  contentItems: UserMessageContentItem[];
  createdAt: Date;
  metadata: UserMessageMetadata;
  pluginContent: Record<string, Record<string, UserMessageContentItem>>;
  sentByPlugin: boolean;
}

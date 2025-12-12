import type { SelectedElement, UserMessage, UserMessageContentItem } from './types.js';

function generateElementContext(element: SelectedElement): string {
  const nodeType = `<node_type>${element.nodeType}</node_type>`;

  const attributes = `
<attributes>
${Object.entries(element.attributes)
  .map(([key, value]) => `<${key}>${value}</${key}>`)
  .join('\n')}
</attributes>`.trim();

  const properties = `
<properties>
${Object.entries(element.ownProperties)
  .map(([key, value]) => `<${key}>${JSON.stringify(value)}</${key}>`)
  .join('\n')}
</properties>`.trim();

  const boundingClientRect = `<bounding_client_rect>
  <width>${element.boundingClientRect.width}</width>
  <height>${element.boundingClientRect.height}</height>
  <top>${element.boundingClientRect.top}</top>
  <left>${element.boundingClientRect.left}</left>
</bounding_client_rect>`;

  const textContent = `<text_content>
  ${element.textContent}
</text_content>`;

  const pluginInfo = `<plugin_info>
  ${element.pluginInfo.map((plugin) => `<${plugin.pluginName}>${plugin.content}</${plugin.pluginName}>`).join('\n')}
</plugin_info>`;

  const xpath = `<xpath>${element.xpath}</xpath>`;

  const parent = element.parent
    ? `<parent>${generateElementContext(element.parent)}</parent>`
    : '';

  return `
  ${nodeType}
  ${attributes}
  ${properties}
  ${boundingClientRect}
  ${textContent}
  ${pluginInfo}
  ${xpath}
  ${parent}
  `;
}

export function buildPrompt(msg: UserMessage): string {
  const pluginContext = Object.entries(msg.pluginContent)
    .map(
      ([pluginName, snippets]) =>
        [
          pluginName,
          Object.entries(snippets).filter(
            ([, snippet]) => snippet.type === 'text',
          ),
        ] as [string, [string, UserMessageContentItem][]]
    )
    .filter(([, snippets]) => snippets.length > 0)
    .map(([pluginName, snippets]) => {
      return `
<plugin_contexts>
<${pluginName}>
${snippets.map((snippet) => `<${snippet[0]}>${(snippet[1] as { type: 'text'; text: string }).text}</${snippet[0]}>`).join('\n')}
</${pluginName}>
</plugin_contexts>
`.trim();
    })
    .join('\n');

  const userMessage = msg.contentItems
    .filter((item) => item.type === 'text')
    .map((item) => (item as { type: 'text'; text: string }).text)
    .join('\n\n');

  return `
<stagewise_request>
<user_message>${userMessage}</user_message>
<context>
  <url>${msg.metadata.currentUrl ?? 'N/A'}</url>
  <page_title>${msg.metadata.currentTitle ?? 'N/A'}</page_title>
  <browser_locale>${msg.metadata.locale}</browser_locale>
  <user_agent>${msg.metadata.userAgent}</user_agent>
  <viewport>
    <width>${msg.metadata.viewportResolution.width}</width>
    <height>${msg.metadata.viewportResolution.height}</height>
    <zoom_level>${msg.metadata.currentZoomLevel}</zoom_level>
    <device_pixel_ratio>${msg.metadata.devicePixelRatio}</device_pixel_ratio>
  </viewport>
</context>
${
  msg.metadata.selectedElements.length > 0
    ? `<selected_elements>
${msg.metadata.selectedElements.map((element, index) => `<element_${index}>${generateElementContext(element)}</element_${index}>`).join('\n')}
</selected_elements>`
    : ''
}
${pluginContext}
</stagewise_request>`.trim();
}

export function buildSimplePrompt(msg: UserMessage): string {
  const userMessage = msg.contentItems
    .filter((item) => item.type === 'text')
    .map((item) => (item as { type: 'text'; text: string }).text)
    .join('\n\n');

  const contextParts: string[] = [];

  if (msg.metadata.currentUrl) {
    contextParts.push(`URL: ${msg.metadata.currentUrl}`);
  }
  if (msg.metadata.currentTitle) {
    contextParts.push(`Page: ${msg.metadata.currentTitle}`);
  }

  if (msg.metadata.selectedElements.length > 0) {
    const elementsDesc = msg.metadata.selectedElements
      .map((el, i) => {
        const parts = [`Element ${i + 1}: <${el.nodeType}>`];
        if (el.attributes.id) parts.push(`id="${el.attributes.id}"`);
        if (el.attributes.class) parts.push(`class="${el.attributes.class}"`);
        if (el.textContent) parts.push(`text="${el.textContent.slice(0, 100)}${el.textContent.length > 100 ? '...' : ''}"`);
        return parts.join(' ');
      })
      .join('\n');
    contextParts.push(`Selected elements:\n${elementsDesc}`);
  }

  const context = contextParts.length > 0
    ? `\n\nContext from stagewise toolbar:\n${contextParts.join('\n')}`
    : '';

  return `${userMessage}${context}`;
}

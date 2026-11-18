import type { SchemaDocument } from '@core/schema/types';

export const galSchema: SchemaDocument = {
  version: '1.1.0',
  tables: [
    {
      id: 'characters',
      displayName: 'Characters',
      idField: 'id',
      fields: [
        { name: 'id', label: 'ID', type: 'string', required: true },
        { name: 'name', label: 'Name', type: 'string', required: true },
        { name: 'portrait', label: 'Portrait', type: 'file' },
        { name: 'color', label: 'Name Color', type: 'color', defaultValue: '#ffffff' }
      ]
    },
    {
      id: 'scenes',
      displayName: 'Scenes',
      idField: 'id',
      fields: [
        { name: 'id', label: 'ID', type: 'string', required: true },
        { name: 'name', label: 'Name', type: 'string', required: true },
        { name: 'background', label: 'Background', type: 'file' },
        { name: 'music', label: 'Music', type: 'file' }
      ]
    },
    {
      id: 'dialogue',
      displayName: 'Dialogue',
      idField: 'id',
      fields: [
        { name: 'id', label: 'ID', type: 'string', required: true },
        { name: 'scene', label: 'Scene', type: 'ref', required: true, ref: { table: 'scenes', display: 'name' } },
        { name: 'order', label: 'Order', type: 'number', required: true, defaultValue: 1 },
        { name: 'speaker', label: 'Speaker', type: 'ref', ref: { table: 'characters', display: 'name' } },
        { name: 'text', label: 'Text', type: 'string', required: true },
        { name: 'voice', label: 'Voice', type: 'file' }
      ]
    },
    {
      id: 'choices',
      displayName: 'Dialogue Choices',
      idField: 'id',
      fields: [
        { name: 'id', label: 'ID', type: 'string', required: true },
        { name: 'source', label: 'Source Dialogue', type: 'ref', required: true, ref: { table: 'dialogue', display: 'text' } },
        { name: 'target', label: 'Target Dialogue', type: 'ref', required: true, ref: { table: 'dialogue', display: 'text' } },
        { name: 'text', label: 'Choice Text', type: 'string', required: true },
        { name: 'order', label: 'Order', type: 'number', required: true }
      ]
    }
  ]
};

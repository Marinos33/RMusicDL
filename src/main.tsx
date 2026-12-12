import React from 'react';
import ReactDOM from 'react-dom/client';
import { App as AntApp, ConfigProvider } from 'antd';
import { Provider } from 'react-redux';
import '@fontsource-variable/archivo/wdth.css';
import App from './App';
import { store } from './store';
import './styles.css';

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <Provider store={store}>
      <ConfigProvider
        theme={{
          token: {
            fontFamily: "'Archivo Variable', sans-serif",
            fontSize: 15,
            borderRadius: 4,
            colorPrimary: '#4c55b3',
            colorError: '#b93a26',
            colorTextBase: '#1b1d3f',
            colorBgElevated: '#f1f0f8',
            colorTextDescription: '#5b5e85',
            colorTextPlaceholder: '#6f7296',
            colorBorder: '#a9abcc',
            boxShadow: '0 12px 40px rgb(16 17 44 / 45%)',
          },
          components: {
            Button: { primaryShadow: 'none', defaultShadow: 'none' },
          },
        }}
      >
        <AntApp>
          <App />
        </AntApp>
      </ConfigProvider>
    </Provider>
  </React.StrictMode>,
);

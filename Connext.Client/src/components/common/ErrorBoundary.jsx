import React from 'react';
import i18n from '../../i18n/index.js';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    if (import.meta.env.DEV) {
      console.error('[ErrorBoundary]', error, info);
    }
  }

  handleReload = () => {
    window.location.reload();
  };

  handleReset = () => {
    this.setState({ hasError: false, error: null });
    window.location.assign('/chat');
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="cnx-fallback-page" role="alert">
        <div className="cnx-fallback-card">
          <div className="cnx-fallback-icon">
            <i className="bi bi-bug-fill" aria-hidden="true"></i>
          </div>
          <h2>{i18n.t('Đã xảy ra sự cố hiển thị')}</h2>
          <p className="text-muted-cnx">
            {i18n.t(
              'Ứng dụng vừa gặp lỗi không mong muốn. Bạn có thể tải lại trang hoặc quay về màn hình chính.',
            )}
          </p>
          {this.state.error?.message && (
            <pre className="cnx-fallback-detail">{this.state.error.message}</pre>
          )}
          <div className="cnx-fallback-actions">
            <button type="button" className="btn btn-gray" onClick={this.handleReset}>
              {i18n.t('Về trang chính')}
            </button>
            <button type="button" className="btn btn-primary" onClick={this.handleReload}>
              <i className="bi bi-arrow-clockwise me-1" aria-hidden="true"></i>
              {i18n.t('Tải lại trang')}
            </button>
          </div>
        </div>
      </div>
    );
  }
}

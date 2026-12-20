// When a screen fails to draw, this shows what happened and a way back, in place of a blank window.
import { Component, type ErrorInfo, type ReactNode } from 'react'

interface State {
  error: Error | null
  copied: boolean
}

export default class Crash extends Component<{ children: ReactNode }, State> {
  state: State = { error: null, copied: false }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Studio could not draw this screen', error, info.componentStack)
  }

  private details() {
    const error = this.state.error
    return error ? `${error.name}: ${error.message}\n${error.stack ?? ''}` : ''
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <main className="crash" role="alert">
        {/* The settings may be what failed, so both languages are shown. */}
        <h1 lang="ar" dir="rtl">
          حصلت مشكلة في عرض الشاشة دي
        </h1>
        <h1 lang="en" dir="ltr">
          This screen could not be shown
        </h1>
        <p lang="ar" dir="rtl">
          شغلك محفوظ. افتح Studio تاني، ولو المشكلة رجعت انسخ التفاصيل وابعتها لنا.
        </p>
        <p lang="en" dir="ltr">
          Your work is saved. Reopen Studio, and if it happens again, copy the details and send them to us.
        </p>
        <div className="crash-actions">
          <button className="primary" onClick={() => window.location.reload()}>
            إعادة الفتح · Reopen
          </button>
          <button
            className="secondary"
            onClick={() =>
              void navigator.clipboard
                ?.writeText(this.details())
                .then(() => this.setState({ copied: true }))
                .catch(() => {})
            }
          >
            {this.state.copied ? 'اتنسخت · Copied' : 'انسخ التفاصيل · Copy details'}
          </button>
        </div>
        <pre dir="ltr">{this.details()}</pre>
      </main>
    )
  }
}

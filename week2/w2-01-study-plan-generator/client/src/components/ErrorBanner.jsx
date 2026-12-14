// Turns an error (status + server message) into one clear sentence for the student.
export function describeError(error) {
  switch (error.status) {
    case 0: return error.message;
    case 400: return error.message;                       // the server's message is specific and safe to show
    case 404: return "That goal could not be found. It may have been deleted.";
    case 409: return "This goal was changed after the preview. Generate a new preview before saving.";
    case 502: return "The AI service had a problem. Nothing was saved. Please try again.";
    case 500: return "Something went wrong on the server. Please try again.";
    default: return error.message;
  }
}

export default function ErrorBanner({ error }) {
  if (!error) return null;
  return <div role="alert" className="banner banner-error">{describeError(error)}</div>;
}

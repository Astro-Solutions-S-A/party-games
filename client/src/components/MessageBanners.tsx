import { Banner } from "./Banner.tsx";

interface MessageBannersProps {
  infoMessage: string | null;
  errorMessage: string | null;
  onClearInfo?: () => void;
  onClearError?: () => void;
}

export function MessageBanners({
  infoMessage,
  errorMessage,
  onClearInfo,
  onClearError,
}: MessageBannersProps) {
  if (!infoMessage && !errorMessage) {
    return null;
  }

  return (
    <>
      {infoMessage && (
        <Banner
          variant="info"
          onClose={onClearInfo}
          closeLabel="Cerrar aviso"
        >
          <span>{infoMessage}</span>
        </Banner>
      )}
      {errorMessage && (
        <Banner
          variant="danger"
          onClose={onClearError}
          closeLabel="Cerrar error"
        >
          <span>{errorMessage}</span>
        </Banner>
      )}
    </>
  );
}

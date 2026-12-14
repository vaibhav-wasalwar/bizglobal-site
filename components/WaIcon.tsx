/** WhatsApp logo (green on a white circle) for the green WhatsApp buttons. */
export default function WaIcon({ size = 20 }: { size?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="wa-ico" src="/icons/whatsapp.png" alt="" width={size} height={size} />;
}

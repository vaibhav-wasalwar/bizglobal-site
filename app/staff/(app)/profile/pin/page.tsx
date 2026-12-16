import { Head } from "../../../bits";
import PinForm from "./PinForm";

export const metadata = { title: "Change PIN" };
export default function Pin() { return <><Head title="Change PIN" back="/staff/profile" /><div className="sa-narrow"><PinForm /></div></>; }

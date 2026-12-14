import { Link } from 'react-router-dom';
import { Globe, House, MapPin, CalendarDays, Images, Phone, Info, Megaphone, Menu, Settings, ArrowRight } from 'lucide-react';
import './WebsiteManagement.css';

const modules = [
 ['home','Home Page','Manage banners, headings and homepage sections.',House],
 ['ventures','Ventures','Manage venture information, images and visibility.',MapPin],
 ['site-visits','Site Visit Settings','Manage pickup points, timings and booking options.',CalendarDays],
 ['gallery','Media Gallery','Manage photos, videos and brochures.',Images],
 ['contact','Contact Details','Manage phone numbers, email and office address.',Phone],
 ['about','About Us','Manage company profile, mission and team.',Info],
 ['offers','Offers & Announcements','Manage promotions and website announcements.',Megaphone],
 ['navigation','Navigation','Manage header menus and footer links.',Menu],
 ['settings','General Settings','Manage website branding and configuration.',Settings],
];
export default function WebsiteManagement() {
 return <main className="wm-page">
  <header className="wm-heading"><Globe size={36}/><div><h1>Website Management</h1><p>Manage your customer website content, settings and information.</p></div></header>
  <section className="wm-grid" aria-label="Website management modules">
   {modules.map(([path,title,description,Icon]) => <Link className="wm-module" key={path} to={`./${path}`}><Icon className="wm-icon" size={34}/><div><h2>{title}</h2><p>{description}</p></div><ArrowRight className="wm-arrow" size={19}/></Link>)}
  </section>
 </main>;
}

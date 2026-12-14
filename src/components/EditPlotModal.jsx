import {useEffect,useState} from 'react';
import { Pencil, X, Layers, Calculator, Save, Trash2, RefreshCw, ArrowLeftRight } from 'lucide-react';
import Swal from 'sweetalert2';
import {supabase} from '../services/supabase';
import './EditPlotModal.css';
export default function EditPlotModal({plot,onClose,onSuccess}) {
 const [form,setForm]=useState({plot_no:plot.plot_no,plot_size:plot.plot_size??'',facing:plot.facing??'',road_width:plot.road_width??'',rate:plot.rate??'',price:plot.price??'',status:plot.status||'Available',venture_id:plot.venture_id||'',customer_id:plot.customer_id==null?'':String(plot.customer_id),premium:!!plot.premium,dtcp:!!plot.dtcp,registration_status:plot.registration_status||'Pending'});
 const [ventures,setVentures]=useState([]),[customers,setCustomers]=useState([]),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState('');
 useEffect(()=>{let active=true; Promise.all([supabase.from('ventures').select('id,village,phase_name'),supabase.from('customers').select('id,name,mobile').order('name')]).then(([v,c])=>{if(!active)return;if(v.error||c.error)setError((v.error||c.error).message);else{setVentures(v.data||[]);setCustomers(c.data||[]);}setLoading(false);}).catch(e=>{if(active){setError(e.message);setLoading(false);}});return()=>{active=false;};},[]);
 function change(e){const {name,value,type,checked}=e.target;setForm(p=>({...p,[name]:type==='checkbox'?checked:value}));}
 async function save(e) {
   e.preventDefault();
   if (saving || loading) return;
   setError('');
   if (form.status !== 'Available' && !form.customer_id) {
     setError('Select a customer for this booking.');
     return;
   }
   const bookingChanged =
     String(form.status === 'Available' ? '' : form.customer_id || '') !== String(plot.customer_id || '') ||
     form.status !== (plot.status || 'Available');
   setSaving(true);
   try {
     if (bookingChanged) {
       const result = await Swal.fire({
         title: 'Confirm booking changes?',
         text: 'Customer property details will be synchronized. Existing payments and agreed amounts remain unchanged. Review affected customer accounts after a transfer or cancellation.',
         icon: 'warning',
         showCancelButton: true,
         confirmButtonText: 'Confirm Changes',
       });
       if (!result.isConfirmed) return;
     }
     const { error } = await supabase.rpc('admin_plot_control', {
       p_id: plot.id,
       p_data: {
         ...form,
         plot_no: Number(form.plot_no),
         plot_size: Number(form.plot_size),
         rate: Number(form.rate),
         price: Number(form.price),
         customer_id: form.status === 'Available' ? null : form.customer_id,
       },
       p_delete: false,
     });
     if (error) throw error;
     onSuccess('update');
   } catch (e) {
     setError(e.message);
   } finally {
     setSaving(false);
   }
 }

 const field=(label,name,type='text',min)=> <div className="edit-form-group" key={name}><label htmlFor={'ep-'+name}>{label}</label><input id={'ep-'+name} name={name} type={type} min={min} step={type==='number'?(name==='plot_no'||name==='plot_size'?1:'0.01'):undefined} required={type==='number'} value={form[name]} onChange={change}/></div>;
 const venture=ventures.find(v=>String(v.id)===String(form.venture_id));
 const money=n=>Number(n||0).toLocaleString('en-IN');
 const calculate=()=>setForm(p=>({...p,price:Math.round(Number(p.rate)*Number(p.plot_size)*100)/100}));
 const select=(label,name,options)=> <div className="edit-form-group"><label htmlFor={'ep-'+name}>{label}</label><select id={'ep-'+name} name={name} value={form[name]} onChange={change}>{options}</select></div>;
 const [custom,setCustom]=useState({});
 const combo=(label,name,choices)=>{
   const manual=custom[name] ?? (!!form[name] && !choices.includes(form[name]));
   return <div className="edit-form-group ep-combo"><label htmlFor={'ep-'+name}>{label}</label><select id={'ep-'+name} value={manual?'__custom__':form[name]} onChange={e=>{const value=e.target.value;setCustom(p=>({...p,[name]:value==='__custom__'}));if(value!=='__custom__')setForm(p=>({...p,[name]:value}));}}><option value="">Select {label}</option>{choices.map(v=><option key={v} value={v}>{v}</option>)}<option value="__custom__">Custom / Manual entry</option></select>{manual&&<input aria-label={label+' manual entry'} name={name} value={form[name]} onChange={change} placeholder={'Enter '+label.toLowerCase()} />}</div>;
 };
 const toggle=(label,name)=><label className="ep-toggle-row"><span>{label}</span><input type="checkbox" name={name} checked={form[name]} onChange={change}/><span className="ep-switch" aria-hidden="true"/></label>;
 async function remove(){const result=await Swal.fire({title:'Delete this plot?',text:'Existing payments are preserved. Review the affected customer account.',icon:'warning',showCancelButton:true,confirmButtonText:'Delete Plot',confirmButtonColor:'#b91c1c'});if(!result.isConfirmed)return;setSaving(true);try{const {error}=await supabase.rpc('admin_plot_control',{p_id:plot.id,p_data:{},p_delete:true});if(error)throw error;onSuccess('delete');}catch(e){setError(e.message);}finally{setSaving(false);}}
 return <div className="edit-plot-overlay"><form className="edit-plot-modal ep-royal" onSubmit={save} role="dialog" aria-modal="true" aria-label="Edit plot">
 <header className="edit-modal-header"><div className="ep-heading"><Pencil size={24}/><div><h2>Edit Plot – #{plot.plot_no}</h2><p>Update property, pricing and booking details</p></div></div><button type="button" className="edit-close-btn" onClick={onClose} disabled={saving} aria-label="Close"><X size={22}/></button></header>
 <div className="ep-body"><div className="ep-summary"><div><small>Venture / Phase</small><strong>{venture?`${venture.village} — ${venture.phase_name}`:'—'}</strong></div><div><small>Plot No.</small><strong>{form.plot_no}</strong></div><div><small>Size</small><strong>{form.plot_size} Sq.Yds</strong></div><div><small>Facing</small><strong>{form.facing||'—'}</strong></div><span className={'ep-status '+form.status.toLowerCase()}>{form.status}</span></div>
 <fieldset disabled={saving||loading} className="ep-fields"><div className="ep-column"><h3><Layers size={19}/> Property Details</h3>
 {select('Venture / Phase','venture_id',[<option key="empty" value="">Select venture</option>,...ventures.map(v=><option key={v.id} value={v.id}>{v.village} — {v.phase_name}</option>)])}
 {field('Plot Number','plot_no','number',1)}{field('Plot Size (Sq.Yds)','plot_size','number',1)}{combo('Facing','facing',['East','West','North','South','North-East','North-West','South-East','South-West','Corner'])}{combo('Road Width','road_width',['20 Ft','24 Ft','30 Ft','33 Ft','40 Ft','50 Ft','60 Ft'])}
 </div><div className="ep-column"><h3><Calculator size={19}/> Pricing &amp; Booking Details</h3>
 <div className="edit-form-group"><label htmlFor="ep-rate">Rate / Sq.Yd (₹)</label><div className="ep-rate"><input id="ep-rate" name="rate" type="number" min="0" step="0.01" required value={form.rate} onChange={change}/><button type="button" onClick={calculate} className="ep-calculate"><Calculator size={15}/> Calculate</button></div></div>
 {select('Assigned Customer','customer_id',[<option key="empty" value="">No customer</option>,...customers.map(c=><option key={c.id} value={String(c.id)}>{c.name} — {c.mobile} (#{c.id})</option>)])}
 {select('Plot Status','status',['Available','Booked','Sold'].map(s=><option key={s}>{s}</option>))}
 {combo('Registration Status','registration_status',['Pending','In Progress','Completed'])}
 </div><div className="ep-price-row">{field('Total Price (₹)','price','number',0)}<strong>₹{money(form.price)}</strong></div><div className="ep-flags">{toggle('Premium Plot','premium')}{toggle('DTCP Approved','dtcp')}</div></fieldset>

 <p className="ep-note">Available releases the plot. Booked or Sold requires a customer. Existing payments and agreed amounts are preserved.</p>{error&&<p role="alert" className="ep-error">{error}</p>}</div>
 <footer className="edit-modal-buttons"><button type="button" className="ep-delete" disabled={saving||loading} onClick={remove}><Trash2 size={16}/> Delete Plot</button><button type="button" className="ep-secondary" disabled={saving||loading||!plot.customer_id} onClick={()=>setForm(p=>({...p,status:'Available',customer_id:''}))}><RefreshCw size={16}/> Cancel Booking</button><button type="button" className="ep-secondary" disabled={saving||loading||!plot.customer_id} onClick={()=>{setForm(p=>({...p,customer_id:'',status:p.status==='Available'?'Booked':p.status}));document.getElementById('ep-customer_id')?.focus();}}><ArrowLeftRight size={16}/> Transfer Booking</button><div className="ep-spacer"/><button type="button" className="edit-cancel-btn" onClick={onClose} disabled={saving}>Cancel</button><button type="submit" className="edit-save-btn" disabled={saving||loading}><Save size={17}/> {saving?'Saving...':'Save Changes'}</button></footer></form></div>;
}

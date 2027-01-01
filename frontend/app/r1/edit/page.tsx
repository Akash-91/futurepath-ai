'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch } from '../../lib/api';

type Item = Record<string, unknown>;
type SectionKey = 'experiences' | 'education' | 'projects' | 'certifications' | 'skills';
type Sections = Record<SectionKey, Item[]>;
type FieldSpec = { key: string; label: string; type?: 'date' | 'number' | 'textarea' | 'list' | 'boolean' | 'select'; options?: string[] };

const specs: Record<SectionKey, { title: string; fields: FieldSpec[]; empty: Item }> = {
  experiences: { title: 'Professional experience', fields: [
    {key:'job_title',label:'Job title'},{key:'company_name',label:'Company'},{key:'employment_type',label:'Employment type'},{key:'location',label:'Location'},
    {key:'start_date',label:'Start date',type:'date'},{key:'end_date',label:'End date',type:'date'},{key:'is_current',label:'I currently work here',type:'boolean'},
    {key:'description',label:'Responsibilities and role description',type:'textarea'},{key:'achievements',label:'Key achievements (one per line)',type:'list'}
  ], empty:{company_name:'',job_title:'',employment_type:'',location:'',start_date:'',end_date:'',is_current:false,description:'',achievements:[]} },
  education: { title: 'Education', fields: [
    {key:'institution',label:'Institution'},{key:'qualification',label:'Qualification / degree'},{key:'field_of_study',label:'Field of study'},
    {key:'start_date',label:'Start date',type:'date'},{key:'end_date',label:'End date',type:'date'},{key:'grade',label:'Grade'},{key:'description',label:'Additional details',type:'textarea'}
  ], empty:{institution:'',qualification:'',field_of_study:'',start_date:'',end_date:'',grade:'',description:''} },
  projects: { title: 'Projects', fields: [
    {key:'name',label:'Project name'},{key:'role',label:'Your role'},{key:'project_url',label:'Project URL'},
    {key:'technologies',label:'Technologies (one per line)',type:'list'},{key:'start_date',label:'Start date',type:'date'},{key:'end_date',label:'End date',type:'date'},{key:'description',label:'Project description and impact',type:'textarea'}
  ], empty:{name:'',role:'',project_url:'',technologies:[],start_date:'',end_date:'',description:''} },
  certifications: { title: 'Certifications', fields: [
    {key:'name',label:'Certification name'},{key:'issuing_organization',label:'Issuing organization'},{key:'credential_id',label:'Credential ID'},{key:'credential_url',label:'Credential URL'},
    {key:'issue_date',label:'Issue date',type:'date'},{key:'expiry_date',label:'Expiry date',type:'date'},{key:'does_not_expire',label:'Does not expire',type:'boolean'}
  ], empty:{name:'',issuing_organization:'',credential_id:'',credential_url:'',issue_date:'',expiry_date:'',does_not_expire:false} },
  skills: { title: 'Skills and technologies', fields: [
    {key:'name',label:'Skill / technology'},{key:'category',label:'Category'},{key:'proficiency_level',label:'Proficiency (1–5)',type:'select',options:['1','2','3','4','5']},
    {key:'years_experience',label:'Years of experience',type:'number'},{key:'last_used_date',label:'Last used',type:'date'},{key:'evidence_notes',label:'Evidence / context',type:'textarea'}
  ], empty:{name:'',category:'',proficiency_level:null,years_experience:'',last_used_date:'',evidence_notes:''} }
};

const inputStyle: React.CSSProperties = { width:'100%',boxSizing:'border-box',padding:'10px 12px',borderRadius:9,border:'1px solid #d5dce5',background:'#fff',font:'inherit',color:'#1e293b' };
const cardStyle: React.CSSProperties = { border:'1px solid #e3e7ed',borderRadius:14,padding:18,background:'#fff',display:'grid',gap:13,marginBottom:14 };
const labelStyle: React.CSSProperties = { display:'grid',gap:6,color:'#334155',fontSize:13,fontWeight:600 };
const buttonStyle: React.CSSProperties = { padding:'9px 13px',borderRadius:9,border:'1px solid #d5dce5',background:'#f8fafc',color:'#26384c',cursor:'pointer',font:'inherit' };
const asText = (v: unknown) => v == null ? '' : String(v);
const asList = (v: unknown) => Array.isArray(v) ? v.map(String).join(', ') : '';

export default function R1EditPage() {
  const router = useRouter();
  const [profile,setProfile] = useState({headline:'',professional_summary:'',current_location:'',years_experience:'',target_roles:'',preferred_work_modes:'',preferred_locations:'',is_open_to_opportunities:false});
  const [sections,setSections] = useState<Sections>({experiences:[],education:[],projects:[],certifications:[],skills:[]});
  const [resumeName,setResumeName] = useState('');
  const [loading,setLoading] = useState(true);
  const [saving,setSaving] = useState(false);
  const [message,setMessage] = useState('');

  useEffect(() => {
    let active = true;
    apiFetch('/r1/career-profile').then(async response => {
      const value = await response.json();
      if (!response.ok) throw new Error(value.detail || 'Could not load career profile.');
      if (!active) return;
      const p = value.profile || {};
      setResumeName(value.primary_resume?.original_filename || '');
      setProfile({
        headline:asText(p.headline),professional_summary:asText(p.professional_summary),current_location:asText(p.current_location),
        years_experience:asText(p.years_experience),target_roles:Array.isArray(p.target_roles)?p.target_roles.join(', '):'',
        preferred_work_modes:Array.isArray(p.preferred_work_modes)?p.preferred_work_modes.join(', '):'',
        preferred_locations:Array.isArray(p.preferred_locations)?p.preferred_locations.join(', '):'',is_open_to_opportunities:Boolean(p.is_open_to_opportunities)
      });
      setSections({
        experiences:(value.experiences||[]).map((x:Item)=>({...x,achievements:asList(x.achievements)})),
        education:value.education||[], projects:(value.projects||[]).map((x:Item)=>({...x,technologies:asList(x.technologies)})),
        certifications:value.certifications||[], skills:value.skills||[]
      });
    }).catch(error => { if(active) setMessage(error instanceof Error?error.message:'Could not load profile.'); })
      .finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  },[]);

  function updateSection(section:SectionKey,index:number,key:string,value:unknown) {
    setSections(current=>({...current,[section]:current[section].map((item,i)=>i===index?{...item,[key]:value}:item)}));
  }
  function addItem(section:SectionKey) {
    setSections(current=>({...current,[section]:[...current[section],{...specs[section].empty}]}));
  }
  function removeItem(section:SectionKey,index:number) {
    setSections(current=>({...current,[section]:current[section].filter((_,i)=>i!==index)}));
  }
  async function save() {
    setSaving(true);setMessage('');
    try {
      const years=profile.years_experience.trim()?Number(profile.years_experience):null;
      if(years!==null&&(!Number.isFinite(years)||years<0||years>99))throw new Error('Years of experience must be between 0 and 99.');
      if(sections.experiences.some(x=>!asText(x.company_name).trim()||!asText(x.job_title).trim()))throw new Error('Every experience entry needs both a job title and company.');
      if(sections.education.some(x=>!asText(x.institution).trim()))throw new Error('Every education entry needs an institution.');
      if(sections.projects.some(x=>!asText(x.name).trim()))throw new Error('Every project needs a project name.');
      if(sections.certifications.some(x=>!asText(x.name).trim()))throw new Error('Every certification needs a name.');
      if(sections.skills.some(x=>!asText(x.name).trim()))throw new Error('Every skill needs a name.');
      if(sections.skills.some(x=>asText(x.years_experience).trim()&&(!Number.isFinite(Number(x.years_experience))||Number(x.years_experience)<0)))throw new Error('Skill experience must be a non-negative number.');
      const payload = {
        profile:{headline:profile.headline.trim()||null,professional_summary:profile.professional_summary.trim()||null,
          current_location:profile.current_location.trim()||null,years_experience:years,
          target_roles:profile.target_roles.split(',').map(x=>x.trim()).filter(Boolean),
          preferred_work_modes:profile.preferred_work_modes.split(',').map(x=>x.trim()).filter(Boolean),
          preferred_locations:profile.preferred_locations.split(',').map(x=>x.trim()).filter(Boolean),is_open_to_opportunities:profile.is_open_to_opportunities},
        experiences:sections.experiences.map(x=>({...x,achievements:asText(x.achievements).split(String.fromCharCode(10)).map(v=>v.trim()).filter(Boolean)})),
        education:sections.education,
        projects:sections.projects.map(x=>({...x,technologies:asText(x.technologies).split(String.fromCharCode(10)).map(v=>v.trim()).filter(Boolean)})),
        certifications:sections.certifications,
        skills:sections.skills.map(x=>({...x,proficiency_level:x.proficiency_level===''?null:x.proficiency_level,
          years_experience:asText(x.years_experience).trim()?Number(x.years_experience):null}))
      };
      const response=await apiFetch('/r1/career-profile',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      const body=await response.json();
      if(!response.ok)throw new Error(body.detail||'Could not save career profile.');
      setMessage('Career profile saved. Review it and confirm the profile when you are satisfied.');
    } catch(error) {setMessage(error instanceof Error?error.message:'Unable to save career profile.');}
    finally{setSaving(false);}
  }

  return <main className="r1-page r1-edit-page" style={{padding:'28px 18px 60px'}}>
    <section style={{maxWidth:1120,margin:'0 auto'}}>
      <a href="/r1" style={{color:'#385b7e',textDecoration:'none'}}>← Career Profile</a>
      <header style={{margin:'18px 0 24px'}}>
        <p style={{color:'#a34b42',fontSize:12,fontWeight:800,letterSpacing:1.5,margin:0}}>CAREER PROFILE EDITOR</p>
        <h1 style={{margin:'8px 0',color:'#1e293b'}}>Edit your professional record</h1>
        <p style={{color:'#64748b',maxWidth:780,lineHeight:1.6}}>This edits your career profile, not the uploaded resume file. Every resume has a separate profile; switching the primary resume loads that resume’s saved information.</p>
        {resumeName&&<p style={{display:'inline-block',padding:'8px 12px',background:'#edf3f8',borderRadius:9,color:'#334e68',fontSize:13}}>Editing profile for <strong>{resumeName}</strong></p>}
      </header>
      {loading?<p>Loading career profile…</p>:<>
        <section style={cardStyle}>
          <div><h2 style={{margin:0}}>Professional identity</h2><p style={{margin:'5px 0 0',color:'#64748b',fontSize:13}}>Your positioning, summary and career preferences.</p></div>
          {([
            ['headline','Professional headline'],['professional_summary','Professional summary'],['current_location','Current location'],
            ['years_experience','Years of experience'],['target_roles','Target roles (comma-separated)'],['preferred_work_modes','Preferred work modes (comma-separated)'],['preferred_locations','Preferred locations (comma-separated)']
          ] as const).map(([key,label])=><label key={key} style={labelStyle}>{label}
            {key==='professional_summary'?<textarea value={profile[key]} onChange={e=>setProfile(s=>({...s,[key]:e.target.value}))} style={{...inputStyle,minHeight:110}}/>:
            <input type={key==='years_experience'?'number':'text'} value={profile[key]} onChange={e=>setProfile(s=>({...s,[key]:e.target.value}))} style={inputStyle}/>}
          </label>)}
          <label style={{display:'flex',gap:8,alignItems:'center',fontSize:13}}><input type="checkbox" checked={profile.is_open_to_opportunities} onChange={e=>setProfile(s=>({...s,is_open_to_opportunities:e.target.checked}))}/> Open to opportunities</label>
        </section>
        {(Object.keys(specs) as SectionKey[]).map(section=><section style={cardStyle} key={section}>
          <div style={{display:'flex',justifyContent:'space-between',gap:12,alignItems:'center',flexWrap:'wrap'}}>
            <div><h2 style={{margin:0}}>{specs[section].title}</h2><p style={{color:'#64748b',fontSize:13,margin:'5px 0'}}>Structured career details used by Target Roles and gap assessments.</p></div>
            <button type="button" style={buttonStyle} onClick={()=>addItem(section)}>+ Add {section==='skills'?'skill':section==='experiences'?'experience':section==='certifications'?'certification':section==='projects'?'project':'education'}</button>
          </div>
          {sections[section].length===0&&<p style={{color:'#64748b',fontSize:13}}>No entries yet.</p>}
          {sections[section].map((item,index)=><article key={asText(item.id)||section+'-'+index} style={{...cardStyle,marginBottom:0,background:'#fbfcfd'}}>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}><strong>{section.slice(0,-1)||'Entry'} {index+1}</strong><button type="button" style={buttonStyle} onClick={()=>removeItem(section,index)}>Remove</button></div>
            <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(210px,1fr))',gap:12}}>
              {specs[section].fields.map(field=>{
                const value=item[field.key];
                if(field.type==='boolean')return <label key={field.key} style={{display:'flex',gap:8,alignItems:'center',fontSize:13}}><input type="checkbox" checked={Boolean(value)} onChange={e=>updateSection(section,index,field.key,e.target.checked)}/>{field.label}</label>;
                if(field.type==='select')return <label key={field.key} style={labelStyle}>{field.label}<select style={inputStyle} value={asText(value)} onChange={e=>updateSection(section,index,field.key,e.target.value?Number(e.target.value):null)}><option value="">Not specified</option>{field.options?.map(option=><option key={option} value={option}>{option} / 5</option>)}</select></label>;
                if(field.type==='textarea'||field.type==='list')return <label key={field.key} style={{...labelStyle,gridColumn:'1 / -1'}}>{field.label}<textarea value={field.type==='list'?asList(value):asText(value)} onChange={e=>updateSection(section,index,field.key,e.target.value)} style={{...inputStyle,minHeight:field.type==='list'?75:90}}/></label>;
                return <label key={field.key} style={labelStyle}>{field.label}<input type={field.type==='number'?'number':field.type==='date'?'date':'text'} min={field.type==='number'?0:undefined} value={asText(value)} onChange={e=>updateSection(section,index,field.key,field.type==='number'?(e.target.value?Number(e.target.value):null):e.target.value)} style={inputStyle}/></label>;
              })}
            </div>
          </article>)}
        </section>)}
        <div style={{position:'sticky',bottom:12,display:'flex',justifyContent:'space-between',gap:12,alignItems:'center',padding:14,background:'rgba(255,255,255,.97)',border:'1px solid #e2e8f0',borderRadius:14,boxShadow:'0 8px 28px rgba(15,23,42,.12)'}}>
          <span style={{color:'#64748b',fontSize:13}}>Save your career record, then review and confirm it.</span>
          <div style={{display:'flex',gap:8}}><button type="button" style={buttonStyle} onClick={()=>router.push('/r1')}>Cancel</button><button type="button" onClick={save} disabled={saving} style={{...buttonStyle,background:'#294e70',color:'#fff',borderColor:'#294e70',fontWeight:700}}>{saving?'Saving…':'Save career profile'}</button></div>
        </div>
      </>}
      {message&&<p role="status" style={{padding:12,borderRadius:10,background:'#f1f5f9',color:'#334155'}}>{message}</p>}
    </section>
  </main>;
}

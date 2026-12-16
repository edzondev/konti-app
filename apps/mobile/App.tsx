import {useEffect,useState} from 'react'
import {ActivityIndicator,Alert,ScrollView,View} from 'react-native'
import {useFonts} from 'expo-font'
import {useIncomingShare} from 'expo-sharing'
import * as Secure from 'expo-secure-store'
import {SafeAreaView,SafeAreaProvider} from 'react-native-safe-area-context'
import {QueryClient,QueryClientProvider,useQuery,useQueryClient} from '@tanstack/react-query'
import {Camera as Lens,ReceiptText,UserRound} from 'lucide-react-native'
import {monthInLima,type DocumentRow} from '@repo/receipt'
import {authClient} from './core/auth-client'
import {api,upload,Duplicate,type Capture} from './api'
import {Account,Login,Settings,key,type Profile} from './Profile'
import {Month} from './Month'
import {Review} from './Review'
import {Camera,detect} from './Camera'
import {Button,T,styles,report,green,muted} from './ui'

function Workspace({id,email}:{id:string;email:string}){
 const cache=useQueryClient()
 const [month,setMonth]=useState(monthInLima)
 const [profile,change]=useState<Profile|undefined>(()=>JSON.parse(Secure.getItem(key(id))??'null'))
 const [settings,edit]=useState(!profile)
 const [account,tab]=useState(false)
 const [camera,scan]=useState(false)
 const [row,open]=useState<DocumentRow>()
 const [uploads,setCount]=useState(0)
 const {resolvedSharedPayloads,clearSharedPayloads,error}=useIncomingShare()
 const list=useQuery({queryKey:['documents',month],queryFn:()=>api<DocumentRow[]>('/documents?month='+month),refetchInterval:q=>q.state.data?.some(r=>r.status==='pending')?2500:false})
 const rows=list.data??[]
 const count=uploads+rows.filter(r=>r.status==='pending').length
 function refresh(saved?:DocumentRow){
 if(saved)setMonth(saved.issueDate?.slice(0,7)??monthInLima(new Date(saved.createdAt)))
 open(undefined)
 cache.invalidateQueries({queryKey:['documents']})
 }
 async function send(c:Capture){
 setCount(n=>n+1)
 try{
 const qr=c.qr??(c.type.startsWith('image/')?await detect(c.uri):undefined)
 const created=await upload({...c,qr})
 setMonth(monthInLima(new Date(created.createdAt)))
 await cache.invalidateQueries({queryKey:['documents']})
 }catch(e){
 if(e instanceof Duplicate&&e.existing)Alert.alert(e.message,e.existing.documentNumber??'El archivo ya existe',[{text:'Cerrar'},{text:'Ver original',onPress:()=>{scan(false);open(e.existing)}}])
 else report(e)
 }finally{setCount(n=>n-1)}
 }
 useEffect(()=>{
 if(error){report(error);clearSharedPayloads();return}
 if(!resolvedSharedPayloads.length)return
 clearSharedPayloads()
 tab(false)
 for(const item of resolvedSharedPayloads){
 if(item.contentUri)send({uri:item.contentUri,type:item.contentMimeType??item.mimeType??'',source:'share'})
 }
 },[resolvedSharedPayloads,error])
 function save(value:Profile){Secure.setItem(key(id),JSON.stringify(value));change(value);edit(false)}
 return <>
 <ScrollView contentContainerStyle={styles.body}>
 {account&&profile?<Account id={id} email={email} profile={profile} edit={()=>edit(true)}/>:list.isPending?<ActivityIndicator/>:list.isError?<Button onPress={()=>list.refetch()}>Reintentar carga</Button>:
 <Month month={month} rows={rows} change={setMonth} scan={()=>scan(true)} email={profile?.email??''} open={r=>r.status==='pending'?Alert.alert('Lectura en curso'):open(r)}/>}
 {!!count&&<T color={muted}>{count} en lectura · puedes seguir capturando</T>}
 </ScrollView>
 <View style={[styles.row,{justifyContent:'space-around',padding:10,backgroundColor:'white'}]}>
 <Button tone="plain" style={{flexDirection:'column',flex:1}} onPress={()=>tab(false)}><ReceiptText color={account?muted:green}/><T size={13} color={account?muted:green}>Comprobantes</T></Button>
 <Button label="Cámara" style={{borderRadius:30,width:60,height:60}} onPress={()=>{tab(false);scan(true)}}><Lens color="white" size={27}/></Button>
 <Button tone="plain" style={{flexDirection:'column',flex:1}} onPress={()=>tab(true)}><UserRound color={account?green:muted}/><T size={13} color={account?green:muted}>Perfil</T></Button></View>
 {settings&&<Settings profile={profile} save={save} close={()=>profile?edit(false):save({tax:'',email:''})}/>}
 {camera&&<Camera count={count} send={send} close={()=>scan(false)}/>}
 {row&&<Review row={row} ruc={profile?.tax??''} close={()=>open(undefined)} done={refresh} again={()=>{open(undefined);scan(true)}}/>}
 </>
}
function SignedIn({id,email}:{id:string;email:string}){
 const [client]=useState(()=>new QueryClient())
 return <QueryClientProvider client={client}><Workspace id={id} email={email}/></QueryClientProvider>
}
export default function App(){
 const [loaded,error]=useFonts({Regular:require('./assets/fonts/Geist-Regular.otf'),Medium:require('./assets/fonts/Geist-Medium.otf'),Mono:require('./assets/fonts/GeistMono-Regular.otf'),MonoMedium:require('./assets/fonts/GeistMono-Medium.otf')})
 const {data,isPending}=authClient.useSession()
 return <SafeAreaProvider><SafeAreaView style={styles.page}>
 {(!loaded&&!error)||isPending?<ActivityIndicator/>:data?<SignedIn key={data.user.id} id={data.user.id} email={data.user.email}/>:<Login/>}
 </SafeAreaView></SafeAreaProvider>
}

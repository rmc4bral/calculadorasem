<?php
declare(strict_types=1);
ini_set('display_errors','0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: private, no-store');
header('X-Content-Type-Options: nosniff');
function reply($body,$status=200){
    http_response_code($status);
    echo json_encode($body, JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR);
    exit;
}
function fail($message,$status=400){reply(['error'=>$message],$status);}
set_exception_handler(function(Throwable $e){
    error_log('Semia: '.get_class($e).' at line '.$e->getLine());
    fail('No se pudo acceder a la base de Semia. Volvé a intentar.',503);
});
function db(){
    $root=realpath($_SERVER['DOCUMENT_ROOT']);
    if (!$root || $root==='/') throw new RuntimeException();
    // Hostinger también puede alojar el subdominio debajo de public_html.
    $dir=dirname($root);
    if (preg_match('~^(.+)/public_html(?:/|$)~',$root,$m)) $dir=$m[1];
    $dir.='/.semia-private';
    umask(0077);
    if (!is_dir($dir) && !mkdir($dir,0700) && !is_dir($dir)) throw new RuntimeException();
    $pdo=new PDO('sqlite:'.$dir.'/semia.sqlite',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
    $pdo->exec('PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS accounts(name TEXT PRIMARY KEY, hash TEXT NOT NULL, data TEXT NOT NULL, rev INTEGER NOT NULL DEFAULT 1);
      CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,name TEXT NOT NULL,expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS attempts(ip TEXT PRIMARY KEY,n INTEGER,until INTEGER);');
    return $pdo;
}
$db=db();
if ($_SERVER['REQUEST_METHOD']==='GET') reply(['online'=>true]);
if ($_SERVER['REQUEST_METHOD']!=='POST' || ($_SERVER['HTTP_X_SEMIA']??'')!=='1'
    || ($_SERVER['HTTP_ORIGIN']??'')!=='https://semia.acopia.app') fail('Origen incorrecto.',403);
$raw=file_get_contents('php://input',false,null,0,8388609);
if(strlen($raw)>8388608) fail('El registro supera los 8 MB. Guardá un respaldo y contactá a soporte.',413);
$input=json_decode($raw);
if(!is_object($input)) fail('Solicitud inválida.');
$action=$input->action??'';
function sql($query,...$args){
    global $db;
    $stmt=$db->prepare($query);
    $stmt->execute($args);
    return $stmt;
}
function validData($d){
    if(!is_object($d)||!is_array($d->moves??null)||!is_object($d->profile??null)
        ||!is_int($d->high??null)||$d->high<0) fail('Datos de cuenta inválidos.');
    foreach($d->moves as $r){
        if(!is_object($r)||!is_string($r->id??null)||!is_int($r->g??null)||!is_string($r->name??null))fail('Movimiento inválido.');
    }
    foreach($d->profile as $list){
        if(!is_array($list)) fail('Perfil inválido.');
        foreach($list as $v)if(!is_string($v)) fail('Perfil inválido.');
    }
}
$cookie='__Host-semia';
$token=hash('sha256',$_COOKIE[$cookie]??'');
$opts=['path'=>'/','secure'=>true,'httponly'=>true,'samesite'=>'Lax'];
$now=time();
if($action==='logout'){
    sql('DELETE FROM sessions WHERE token=?',$token);
    setcookie($cookie,'',$opts+['expires'=>1]);
    reply(['ok'=>true]);
}
if(in_array($action,['login','register','migrate'],true)){
    $name=$input->name??'';
    $pass=$input->pass??'';
    if(!is_string($name)||!preg_match('/^[a-z0-9._-]{3,40}$/D',$name)||!is_string($pass)||strlen($pass)>512||!$pass)fail('Revisá el usuario y la contraseña.');
    $ip=hash('sha256',$_SERVER['REMOTE_ADDR']);
    sql('DELETE FROM attempts WHERE until<=?',$now);
    sql('INSERT INTO attempts VALUES(?,1,?) ON CONFLICT(ip) DO UPDATE SET n=n+1',$ip,$now+600);
    if(sql('SELECT n FROM attempts WHERE ip=?',$ip)->fetchColumn()>20)fail('Demasiados intentos. Probá en 10 minutos.',429);
    $hash=sql('SELECT hash FROM accounts WHERE name=?',$name)->fetchColumn();
    $secret=base64_encode(hash('sha384',$pass,true));
    $newHash=null;
    if($action==='login'){
        if(!$hash || !password_verify($secret,$hash))fail('Usuario o contraseña incorrectos. Si usabas la versión anterior, elegí «Migrar mi cuenta» en el equipo original.',401);
        sql('DELETE FROM attempts WHERE ip=?',$ip);
    }else{
        if($hash)fail('Esta cuenta ya existe en Semia. Ingresá con tu contraseña.',409);
        if($name==='rmaldonado' && (!hash_equals('7d1656302dadd0e7b00184e3bc7e76cc8ecdd00bed12abea39932d7e5aeedd55',hash('sha256',trim((string)($input->code??''))))))fail('Usuario reservado. Usá el código privado de migración.',403);
        if(strlen($pass)<10||strtolower($pass)===$name||($input->terms??false)!==true)fail('Revisá la contraseña y la aceptación de los términos.');
        $data=$input->data??null;
        validData($data);
        $reg=$data->registration??null;
        if(!is_object($reg))fail('Datos de registro inválidos.');
        if($action==='register' && (!filter_var($reg->email??'',FILTER_VALIDATE_EMAIL)||!trim($reg->firstName??'')||!trim($reg->lastName??'')))fail('Completá el nombre, apellido y correo.');
        $reg->acceptedAt=gmdate('c');
        $reg->termsVersion='semia-online-1';
        $reg->verifiedAt=null;
        $newHash=password_hash($secret,PASSWORD_DEFAULT);
    }
    $db->beginTransaction();
    if($newHash){
        if(!sql('INSERT OR IGNORE INTO accounts(name,hash,data) VALUES(?,?,?)',$name,$newHash,json_encode($data,JSON_THROW_ON_ERROR))->rowCount())fail('La cuenta ya existe.',409);
    }
    sql('DELETE FROM sessions WHERE expires<=? OR token=?',$now,$token);
    $key=bin2hex(random_bytes(32));
    $keep=($input->remember??false)===true;
    $until=$now+($keep?2592000:86400);
    sql('INSERT INTO sessions VALUES(?,?,?)',hash('sha256',$key),$name,$until);
    $db->commit();
    setcookie($cookie,$key,$opts+['expires'=>$keep?$until:0]);
    reply(['user'=>$name]);
}
$name=sql('SELECT name FROM sessions WHERE token=? AND expires>?',$token,$now)->fetchColumn();
if($action==='session')reply(['user'=>$name?:null]);
if(!$name||$name!==($input->user??null))fail('La sesión cambió. Volvé a ingresar.',401);
if($action==='read'){
    $row=sql('SELECT data,rev FROM accounts WHERE name=?',$name)->fetch(PDO::FETCH_OBJ);
    reply(['data'=>json_decode($row->data),'rev'=>(int)$row->rev]);
}
if($action==='save'){
    $d=$input->data??null;
    validData($d);
    $old=sql('SELECT data FROM accounts WHERE name=? AND rev=?',$name,$input->rev??0)->fetchColumn();
    $conflict='La cuenta cambió en otro equipo. Actualizá antes de volver a guardar.';
    if(!$old)fail($conflict,409);
    $old=json_decode($old);
    $d->registration=$old->registration;
    $d->high=max($old->high,$d->high);
    if(!sql('UPDATE accounts SET data=?, rev=rev+1 WHERE name=? AND rev=?',json_encode($d,JSON_THROW_ON_ERROR),$name,$input->rev)->rowCount())fail($conflict,409);
    reply(['ok'=>true]);
}
fail('Operación inválida.');

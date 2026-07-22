from core.models.article import Article
from core.models.config_management import ConfigManagement
from core.models.feed import Feed
from core.models.message_task import MessageTask
from core.models.filter_rule import FilterRule
from core.db import Db,DB
from core.config import cfg
import time
from core.print import print_info, print_error
def init_user(_db: Db):
    """桌面免登：不再创建/宣传登录账号。"""
    print_info("桌面免登模式：跳过应用账号初始化")

def sync_models():
     # 同步模型到表结构
         from data_sync import DatabaseSynchronizer
         DB.create_tables()
         time.sleep(3)
         synchronizer = DatabaseSynchronizer(db_url=cfg.get("db",""))
         synchronizer.sync()
         print_info("模型同步完成")

def init():
    sync_models()
    init_user(DB)

if __name__ == '__main__':
    init()
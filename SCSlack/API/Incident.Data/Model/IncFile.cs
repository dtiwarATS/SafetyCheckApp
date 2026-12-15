using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;

namespace Incident.Data.Model
{
    public class IncFile
    {
        public string id { get; set; }
        public string incFileId { get; set; }
        public string name { get; set; }
        public string mimetype { get; set; }
        public string filetype { get; set; }
        public string user { get; set; }
        public Int64 size { get; set; }
        public string file_url { get; set; }
    }
}
